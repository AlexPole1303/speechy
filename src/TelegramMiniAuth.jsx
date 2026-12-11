import React, {useEffect, useState} from 'react'
import {captureTelegramEntry,enterMini,finishMiniLaunch,miniLaunch} from './telegram-navigation'
import {startTelegramViewport} from './telegram-viewport'
import {PageLoader} from './StatusPages'

// The school UI only mounts after the signed launch has been accepted by the server.
export default function TelegramMiniAuth() {
  const [error,setError]=useState(''), [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true,started=false,timer,watchdog
    async function verify() {
      if (!active||started||!miniLaunch()) return
      started=true
      clearTimeout(timer);clearTimeout(watchdog)
      try {
        const result=await enterMini('login')
        if (active && result.approved) {startTelegramViewport();finishMiniLaunch(result)}
      } catch (e) {
        if (active) setError(e.message)
      }
    }
    function sdkReady() {
      if (!active) return
      if (miniLaunch()) void verify()
      else queueMicrotask(()=>{if(active)window.dispatchEvent(new Event('speechy-telegram-launch-missing'))})
    }
    function sdkFailed() {
      if (!active||started) return
      if (miniLaunch()) void verify()
      else setError('Не удалось загрузить Telegram. Проверьте подключение и повторите.')
    }
    // On reload, let the official SDK restore its launch parameters before
    // distinguishing a signed web app from an ordinary link in Telegram's browser.
    window.addEventListener('speechy-telegram-ready',sdkReady)
    window.addEventListener('speechy-telegram-sdk-failed',sdkFailed)
    captureTelegramEntry()
    if (window.Telegram?.WebApp) sdkReady()
    else {
      timer=setTimeout(verify,1500)
      watchdog=setTimeout(sdkFailed,12000)
    }
    return ()=>{
      active=false;clearTimeout(timer);clearTimeout(watchdog)
      window.removeEventListener('speechy-telegram-ready',sdkReady)
      window.removeEventListener('speechy-telegram-sdk-failed',sdkFailed)
    }
  },[retry])
  return <PageLoader full label="Проверяем подтверждение…" error={error} retry={()=>{setError('');setRetry(v=>v+1)}}/>
}
