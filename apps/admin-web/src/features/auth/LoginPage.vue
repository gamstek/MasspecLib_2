<script setup lang="ts">
import Brand from '../../layouts/Brand.vue'

// An illustrative spectrum, independent of the internal library and login status.
const peaks = [[36,7],[44,12],[49,3],[53,9],[58,18],[65,5],[71,9],[76,54],[77,14],[81,7],[89,16],[92,4],[99,11],[104,7],[111,29],[112,8],[117,4],[123,100],[124,23],[129,5],[136,8],[140,15],[146,3],[154,7],[161,23],[162,4],[167,14],[179,7],[185,9],[188,67],[189,12],[194,4],[203,18],[211,5],[216,13],[221,4],[230,9],[237,2],[245,30],[246,5],[252,3],[260,8],[268,5],[274,2],[282,11],[291,4]] as const
</script>
<template>
  <main class="signin">
    <section class="instrument">
      <Brand />
      <div class="figure">
        <h2>质谱数据管理平台</h2>
        <svg class="spectrum" viewBox="0 0 568 284" preserveAspectRatio="xMidYMid meet" aria-label="质谱峰示意图" role="img">
          <g v-for="tick in [0,25,50,75,100]" :key="tick" :transform="`translate(0 ${244-tick*2})`">
            <path d="M36 0H548" :stroke="tick?'#315057':'#648589'" :stroke-dasharray="tick?'3 5':'none'"/>
            <text x="26" y="4" text-anchor="end">{{tick}}</text>
          </g>
          <g v-for="tick in [50,100,150,200,250]" :key="tick" :transform="`translate(${tick*1.9-19} 244)`">
            <path d="M0 0v5" stroke="#648589"/><text y="24" text-anchor="middle">{{tick}}</text>
          </g>
          <g v-for="[mz,abundance] in peaks" :key="mz" :transform="`translate(${mz*1.9-19} 244)`">
            <path :d="`M0 0v-${abundance*2}`" :stroke="abundance>40?'#9bf8de':'#45b6ac'" stroke-width="2"/>
            <text v-if="abundance>40" :y="-abundance*2-10" text-anchor="middle" class="peak">{{mz}}</text>
          </g>
          <text x="36" y="16">相对强度 (%)</text><text x="548" y="268" text-anchor="end">m/z</text>
        </svg>
      </div>
      <footer>合肥引力波智谱科技有限公司</footer>
    </section>
    <section class="account">
      <h1>谱库工作台</h1>
      <p role="status">当前会话已结束，请使用企业账号重新登录。</p>
      <a class="control" href="/">通过钉钉重新登录</a>
    </section>
  </main>
</template>
<style scoped>
.signin{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(380px,1fr);min-height:100vh;min-height:100dvh;background:white}
.instrument{display:flex;flex-direction:column;justify-content:space-between;gap:28px;padding:clamp(24px,5dvh,60px) clamp(28px,4vw,76px);background:#102d34;color:#f4fffc;min-width:0}
.brand{color:inherit}.instrument :deep(.brand svg){color:#75e3cd}
.figure{width:100%;max-width:760px;margin:auto}
h2{font-size:clamp(24px,1.25rem + 1vw,40px);margin:0 0 32px;font-weight:500}
.spectrum{display:block;width:100%;height:auto;max-height:44dvh;aspect-ratio:2;fill:#b1cece;font:13px ui-monospace,monospace}
.peak{fill:#d4fff2;font-size:14px}footer{color:#aac5c5;font-size:13px}
.signin :deep(.account){margin:auto;border:none;padding:28px;width:min(100%,420px);max-width:none}
@media(max-width:800px){.signin{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr}.instrument{padding:20px 24px;gap:12px}.figure{display:flex;align-items:center;justify-content:space-between;gap:12px}.spectrum{width:50%;max-height:100px}h2{font-size:18px;margin:0}footer{display:none}.signin :deep(.account){padding:24px}}
@media(max-height:520px){.instrument{gap:12px;padding-block:16px}h2{margin-bottom:12px}.spectrum{max-height:32dvh}}
</style>
