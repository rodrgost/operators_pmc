<template>
<div class="startup-screen" role="status" aria-live="polite" aria-label="Carregando OPERATORS — PMC Command">
  <img src="/icons/icon-192.png?v=shield" width="112" height="112" alt="">
  <h1>OPERATORS<span>PMC COMMAND</span></h1>
  <p>Carregando…</p>
</div>
</template>
<style scoped>
.startup-screen{position:fixed;inset:0;z-index:10000;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:24px;padding-bottom:max(24px,env(safe-area-inset-bottom));background:#080808;color:#f5f5f5;text-align:center;font-family:Arial,sans-serif}.startup-screen img{display:block;width:112px;height:112px;object-fit:contain}.startup-screen h1{margin:0;font-family:"Barlow Condensed",Arial,sans-serif;font-size:clamp(28px,9vw,36px);font-weight:700;line-height:1.15;letter-spacing:.08em}.startup-screen h1 span{display:block;margin-top:8px;font-family:"Barlow Semi Condensed",Arial,sans-serif;font-size:16px;font-weight:600;line-height:1.4;letter-spacing:.16em}.startup-screen p{margin:0;color:#aaa;font-size:14px;line-height:1.5}
</style>
