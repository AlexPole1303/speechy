#!/usr/bin/env python3
"""Train Speechy's article-grouped English readability ranker. Requires Python 3 and NumPy."""
import argparse
import collections
import concurrent.futures
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import re
import subprocess
import unicodedata

import numpy as np

OSE = "37f8db3945cd2f3cc0caafe45674147b224349be"
WIKI = "2ba4a5005fbff68ab0f863891cf977c50fdcda29"
SOURCE_SHA256 = "f99c01b99bc350513eeb0bf20bfda3c8e5898f5db1beedd1231e3da019016e72"
WIKI_SHA256 = "edefde3a3686e9f6fea9c738fde6628ab8fc26a6b5797f75023a274d76cc278a"
ROOT = Path(__file__).resolve().parents[1]
SEED = "Speechy paragraph readability v1"
TOKEN = re.compile(r"[a-z]+(?:'[a-z]+)?")
CLAUSES = set("because although though while whereas since unless despite whilst hence nevertheless therefore however if whether which whose whom whenever consequently moreover furthermore".split())
FUNCTION = set("a an the and or so but of on in at by for to from with is are was were be been being has have had it its this that these those can could will would may might must should do does did we you i he she they there their our his her".split())
FEATURES = ["logWords","logWordsPerSentence","meanLetters","meanVowelGroups","longWordFraction",
            "veryLongFraction","threeVowelFraction","functionFraction","clauseFraction","abstractSuffixFraction",
            "contractionFraction","commaDensity","semicolonDensity","hyphenDensity","logVocabularyRatio",
            "meanRarity","unseenFraction"]

def fetch(url, path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        temp=path.with_suffix(path.suffix+".part")
        subprocess.run(["curl","--retry","2","--max-time","45","--fail","--silent","--show-error","--location",url,"--output",str(temp)],check=True)
        temp.replace(path)
    return path.read_bytes()

def textsources(cache):
    tree=json.loads(fetch(f"https://api.github.com/repos/nishkalavallabhi/OneStopEnglishCorpus/git/trees/{OSE}?recursive=1",cache/OSE/"tree.json"))
    entries=sorted((x for x in tree["tree"] if x["path"].startswith("Texts-Together-OneCSVperFile/") and x["path"].endswith(".csv")),key=lambda x:x["path"])
    def source(entry):
        from urllib.parse import quote
        name=entry["path"]
        data=fetch("https://raw.githubusercontent.com/nishkalavallabhi/OneStopEnglishCorpus/"+OSE+"/"+quote(name),cache/OSE/name)
        assert hashlib.sha1(b"blob "+str(len(data)).encode()+b"\x00"+data).hexdigest()==entry["sha"],name
        try: decoded=data.decode("utf-8-sig")
        except UnicodeDecodeError: decoded=data.decode("cp1252",errors="replace")
        rows=list(csv.reader(io.StringIO(decoded)))
        assert [x.strip().lower() for x in rows[0][:3]]==["elementary","intermediate","advanced"],name
        return name,rows[1:],hashlib.sha256(data).hexdigest()
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        return list(pool.map(source,entries))

def clean(text):
    return " ".join(unicodedata.normalize("NFKC",text).replace("’","'").replace("‘","'").split()).lower()

def tokens(text):
    return TOKEN.findall(clean(text))

def key_score(value):
    return hashlib.sha256((SEED+"|"+value).encode()).hexdigest()

def prepare(sources):
    samples=[]; triples=[]; parent={name:name for name,_,_ in sources}
    def root(name):
        while parent[name]!=name:
            parent[name]=parent[parent[name]];name=parent[name]
        return name
    def merge(a,b):
        a,b=root(a),root(b)
        if a!=b: parent[max(a,b)]=min(a,b)
    exact={}; shingles=[];shingle_owners=[]; index=collections.defaultdict(list)
    for name,rows,_ in sources:
        for cells in rows:
            if len(cells)!=3:continue
            triple=[]
            for rank,cell in enumerate(cells):
                text=clean(cell); ts=tokens(text)
                if not 8<=len(ts)<=160:triple.append(None);continue
                key=" ".join(ts)
                if key in exact:merge(name,exact[key])
                else:
                    exact[key]=name
                    grams=set(zip(ts,ts[1:],ts[2:],ts[3:],ts[4:]))
                    candidates=set(i for g in grams for i in index[g])
                    for i in candidates:
                        if root(name)==root(shingle_owners[i]):continue
                        other=shingles[i]
                        if min(len(grams),len(other))/max(len(grams),len(other))>=.75 and len(grams&other)/len(grams|other)>=.75:
                            merge(name,shingle_owners[i])
                    for g in grams:index[g].append(len(shingles))
                    shingles.append(grams);shingle_owners.append(name)
                triple.append(len(samples));samples.append((text,ts,rank,name))
            if sum(v is not None for v in triple)>=2:triples.append(triple)
    groups=sorted({root(name) for name,_,_ in sources},key=key_score)
    cut1,cut2=round(.70*len(groups)),round(.85*len(groups))
    assignment={g:("train" if i<cut1 else "validation" if i<cut2 else "test") for i,g in enumerate(groups)}
    split={name:assignment[root(name)] for name in parent}
    pairs={k:[] for k in ["train","validation","test"]}
    for tri in triples:
        for i,j in [(0,1),(1,2),(0,2)]:
            if tri[i] is None or tri[j] is None:continue
            a,b=tri[i],tri[j]
            if samples[a][1]==samples[b][1]:continue
            pairs[split[samples[a][3]]].append((a,b))
    return samples,{k:np.asarray(v,dtype=int) for k,v in pairs.items()},split,{name:root(name) for name in parent}

def vocabularies(samples,pairs,split):
    train=[i for i,row in enumerate(samples) if split[row[3]]=="train"]
    docs=collections.Counter()
    for i in train:docs.update(set(samples[i][1]))
    rarity={w:round(min(8.,math.log((len(train)+1)/(df+1))),6) for w,df in sorted(docs.items()) if df>=3}
    delta=collections.Counter(); presence=collections.Counter()
    for a,b in pairs["train"]:
        lo,hi=set(samples[a][1]),set(samples[b][1])
        for w in hi-lo:delta[w]+=1;presence[w]+=1
        for w in lo-hi:delta[w]-=1;presence[w]+=1
    style=sorted((w for w in presence if presence[w]>=9),key=lambda w:(-abs(delta[w])/math.sqrt(presence[w]+12),w))
    return rarity,style

def numeric(text,ts,rarity):
    n=len(ts);n_safe=max(1,n)
    sentences=max(1,len(re.findall(r"[.!?]+(?=\s|$)",text)))
    lengths=[len(t) for t in ts]
    groups=[max(1,len(re.findall("[aeiouy]+",t))) for t in ts]
    freq=lambda fn:sum(fn(t) for t in ts)/n_safe
    return [math.log1p(n),math.log1p(n/sentences),sum(lengths)/n_safe,sum(groups)/n_safe,
            sum(x>=7 for x in lengths)/n_safe,sum(x>=10 for x in lengths)/n_safe,sum(x>=3 for x in groups)/n_safe,
            freq(lambda w:w in FUNCTION),freq(lambda w:w in CLAUSES),
            freq(lambda w:bool(re.search("(?:tion|sion|ity|ism|ance|ence|ment|ology|isation|ization|ative|ous|ive|able|ical)$",w))),
            freq(lambda w:"'" in w),text.count(",")/n_safe,(text.count(";")+text.count(":"))/n_safe,
            text.count("-")/n_safe,math.log1p(len(set(ts)))-math.log1p(n),sum(rarity.get(t,8.) for t in ts)/n_safe,
            freq(lambda w:w not in rarity)]

def matrix(samples,rarity,style):
    result=np.zeros((len(samples),len(FEATURES)+len(style)),dtype=np.float64)
    words={w:len(FEATURES)+i for i,w in enumerate(style)}
    for i,(text,ts,_,_) in enumerate(samples):
        result[i,:len(FEATURES)]=numeric(text,ts,rarity)
        for w,n in collections.Counter(ts).items():
            if w in words:result[i,words[w]]=min(3,n)/math.sqrt(max(1,len(ts)))
    return result

def pair_accuracy(scores,pairs):
    d=scores[pairs[:,1]]-scores[pairs[:,0]]
    return float(np.mean((d>1e-10)+.5*(abs(d)<=1e-10)))

def fit(diff,regularization):
    coeff=np.zeros(diff.shape[1]);m=np.zeros_like(coeff);v=np.zeros_like(coeff)
    for i in range(1,151):
        gap=np.clip(diff@coeff,-30,30)
        grad=-(diff.T@(1/(1+np.exp(gap))))/len(gap)+regularization*coeff
        m=.9*m+.1*grad;v=.99*v+.01*grad*grad
        coeff-=.055*(m/(1-.9**i))/(np.sqrt(v/(1-.99**i))+1e-8)
    return coeff

def ranks(data):
    order=np.argsort(data,kind="stable");result=np.empty(len(order));start=0
    while start<len(order):
        stop=start+1
        while stop<len(order) and data[order[stop]]==data[order[start]]:stop+=1
        result[order[start:stop]]=(start+stop-1)/2;start=stop
    return result

def external(cache,model):
    filename="CEFR-SP_Wikiauto_test.txt"
    raw=fetch("https://raw.githubusercontent.com/yukiar/CEFR-SP/"+WIKI+"/CEFR-SP/Wiki-Auto/"+filename,cache/WIKI/filename)
    if hashlib.sha256(raw).hexdigest()!=WIKI_SHA256: raise ValueError("Unexpected CEFR-SP test file checksum.")
    examples=[];labels=[];total=0
    for line in raw.decode().splitlines():
        bits=line.split("\t")
        if len(bits)!=3:continue
        total+=1
        text=clean(bits[0]);ts=tokens(text)
        if len(ts)<8 or len(ts)>160:continue
        examples.append((text,ts,0,""));labels.append((int(bits[1])+int(bits[2]))/2)
    x=matrix(examples,model["rarity"],model["lexicon"])
    scores=(x-np.asarray(model["mean"]))/np.asarray(model["scale"])@np.asarray(model["weights"])
    labels=np.asarray(labels);fk=.39*np.expm1(x[:,1])+11.8*x[:,3]-15.59
    corr=lambda v:round(float(np.corrcoef(ranks(v),ranks(labels))[0,1]),4)
    return {"rows":len(examples),"totalRows":total,"rankCorrelation":corr(scores),"lengthCorrelation":corr(x[:,0]),"readabilityFormulaCorrelation":corr(fk),"sha256":hashlib.sha256(raw).hexdigest()}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,required=True)
    parser.add_argument("--output",type=Path,default=ROOT/"server"/"model-readability.json")
    args=parser.parse_args()
    sources=textsources(args.cache)
    source_digest=hashlib.sha256("\n".join(n+" "+d for n,_,d in sources).encode()).hexdigest()
    if source_digest!=SOURCE_SHA256: raise ValueError("Unexpected OneStopEnglish input manifest checksum.")
    samples,pairs,split,groups=prepare(sources)
    rarity,style=vocabularies(samples,pairs,split)
    style=style[:448];x=matrix(samples,rarity,style)
    trainrows=np.array([i for i,row in enumerate(samples) if split[row[3]]=="train"])
    mean=x[trainrows].mean(axis=0);scale=np.maximum(x[trainrows].std(axis=0),.035)
    z=(x-mean)/scale; train=pairs["train"]; diff=z[train[:,1]]-z[train[:,0]]
    best=(-1,None)
    for size in sorted({0,min(160,len(style)),len(style)}):
        width=len(FEATURES)+size
        for penalty in [.04,.16]:
            coeff=fit(np.ascontiguousarray(diff[:,:width]),penalty)
            score=pair_accuracy(z[:,:width]@coeff,pairs["validation"])
            if score>best[0]+1e-8:best=(score,(size,penalty,coeff))
    size,penalty,coeff=best[1];width=len(coeff);scores=z[:,:width]@coeff
    med=float(np.median(scores[trainrows]));q1,q3=np.quantile(scores[trainrows],[.25,.75]);spread=float(max(.2,(q3-q1)/1.349))
    fk=.39*np.expm1(x[:,1])+11.8*x[:,3]-15.59
    metric={}
    for part,partpairs in pairs.items():
        subset=[i for i,row in enumerate(samples) if split[row[3]]==part]
        names=sorted(n for n,v in split.items() if v==part)
        metric[part]={"articles":len(names),"families":len({groups[n] for n in names}),"paragraphVersions":len(subset),"nonIdenticalPairs":len(partpairs),
          "modelPairAccuracy":round(pair_accuracy(scores,partpairs),4),"lengthPairAccuracy":round(pair_accuracy(x[:,0],partpairs),4),
          "readabilityFormulaPairAccuracy":round(pair_accuracy(fk,partpairs),4),"familyMembershipSha256":hashlib.sha256("\n".join(names).encode()).hexdigest()}
    rng=np.random.default_rng(411)
    held=pairs["test"];families=np.array([groups[samples[a][3]] for a,b in held]);unique=np.unique(families)
    def outcomes(s):
        delta=s[held[:,1]]-s[held[:,0]]
        return (delta>1e-10)+.5*(abs(delta)<=1e-10)
    ours=outcomes(scores);ref=outcomes(fk)
    family=np.asarray([[np.sum(ours[families==n]),np.sum((ours-ref)[families==n]),np.sum(families==n)] for n in unique])
    boot=family[rng.integers(len(unique),size=(1200,len(unique)))].sum(axis=1)
    metric["test"]["articleBootstrap95"]=[round(float(v),4) for v in np.quantile(boot[:,0]/boot[:,2],[.025,.975])]
    metric["test"]["gainVsFormula95"]=[round(float(v),4) for v in np.quantile(boot[:,1]/boot[:,2],[.025,.975])]
    model={"id":"speechy-readability-ose-v1","license":"CC BY-SA 4.0","credit":"Sowmya Vajjala and Ivana Lučić (2018), OneStopEnglish; model trained from aligned paragraphs.",
           "datasetRevision":OSE,"inputSha256":source_digest,
           "features":FEATURES,"rarity":rarity,"lexicon":style[:size],"weights":np.round(coeff,8).tolist(),"mean":np.round(mean[:width],8).tolist(),
           "scale":np.round(scale[:width],8).tolist(),"scoreCenter":round(med,8),"scoreSpread":round(spread,8),
           "eligibleWords":[8,160],"l2":penalty,"metrics":metric}
    model["externalWiki"]=external(args.cache,model)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(model,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n")
    print(json.dumps({k:model[k] for k in ["id","metrics","externalWiki","inputSha256","l2"]},indent=2))
    print("Lexical features:",size,"Rarity terms:",len(rarity),"Model bytes:",args.output.stat().st_size)
if __name__=="__main__":main()
