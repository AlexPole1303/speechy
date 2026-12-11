import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import {uiLanguage} from './tooling/ui-language.mjs';
import { pathToFileURL } from 'node:url';
import {readFileSync, existsSync} from 'node:fs';
import { resolve } from 'node:path';
import installManifest from './api/install-manifest.js';
function missingNavigation(root) {
  return (req,res,next)=>{
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname === '/api/install-manifest') return installManifest(req,res);
    if (url.pathname === '/school' || url.pathname === '/school/') {
      req.url = '/index.html' + url.search;
      return next();
    }
    if (!['GET','HEAD'].includes(req.method) || (!req.headers.accept?.includes('text/html') && url.pathname!=='/404')) return next();
    const path = url.pathname;
    if(path==='/' || path==='/index.html' || /^\/(?:api|@[^/]+|src|server|tooling|node_modules|assets)\//.test(path) || existsSync(resolve(root,'.'+path))) return next();
    res.statusCode=404; res.setHeader('content-type','text/html; charset=utf-8');
    res.end(req.method==='HEAD'?undefined:readFileSync(resolve(root,'404.html')));
  };
}
export default defineConfig(({mode})=>({
  plugins:[uiLanguage(),react(),{name:'speechy-not-found',
    configureServer(server){server.middlewares.use(missingNavigation(resolve('public')));},
    configurePreviewServer(server){server.middlewares.use(missingNavigation(resolve('dist')));}
  },{name:'speechy-api',apply:'serve',configureServer(server){
    Object.assign(process.env,loadEnv(mode,process.cwd(),['DATABASE_','OPENAI_','TELEGRAM_','REMINDER_','WEB_PUSH_','APP_ORIGIN']));
    server.middlewares.use(async(req,res,next)=>{
      const path=(req.url||'').split('?')[0];if(!['/api/speechy','/api/media'].includes(path))return next();
      try{const {httpHandler}=await import(pathToFileURL(resolve('server/http.js')).href);await httpHandler(req,res,path==='/api/media');}catch(error){next(error);}
    });
  }}],server:{host:'0.0.0.0',port:4173,strictPort:true},build:{target:'es2022'}
}));
