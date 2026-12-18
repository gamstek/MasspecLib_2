<script setup lang="ts">
import { ref } from 'vue';
import { User, Lock, View, Hide } from '@element-plus/icons-vue';
import { call } from '../../api/http';
const props = defineProps({ change: Boolean, message: String });
const emit = defineEmits(['done']);
const username = ref(''),
  password = ref(''),
  next = ref(''),
  visible = ref(false),
  busy = ref(false),
  error = ref('');
async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    if (props.change)
      await call('POST', '/password', { current: password.value, password: next.value });
    else
      await call('POST', '/login', { username: username.value.trim(), password: password.value });
    emit('done');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <form
    class="account"
    method="post"
    :action="change ? '/password' : '/login'"
    @submit.prevent="submit"
  >
    <h1 v-if="!change">谱库管理登录</h1>
    <p class="hint" v-if="!change">使用管理员账号进入质谱数据库工作台</p>
    <template v-if="!change">
      <label for="username">管理员账号</label>
      <div class="input-wrap"><User aria-hidden="true"/>
      <input
        id="username"
        name="username"
        v-model="username"
        autocomplete="username"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        required
      />
      </div>
    </template>
    <label for="password">{{ change ? '当前密码' : '密码' }}</label>
    <div class="input-wrap"><Lock aria-hidden="true"/>
      <input
        id="password"
        name="password"
        :type="visible ? 'text' : 'password'"
        v-model="password"
        autocomplete="current-password"
        required
      />
      <button class="eye" type="button" aria-label="显示密码" :aria-pressed="visible" @click="visible = !visible">
        <Hide v-if="visible"/><View v-else/>
      </button>
    </div>
    <template v-if="change">
      <label for="next">新密码（10–128 位）</label>
      <input
        id="next"
        name="next"
        type="password"
        v-model="next"
        minlength="10"
        maxlength="128"
        autocomplete="new-password"
        required
      />
    </template>
    <button class="control primary" type="submit" :disabled="busy">
      {{ busy ? '请稍候…' : change ? '更新密码并退出' : '登录' }}
    </button>
    <p role="alert">{{ error || message }}</p>
  </form>
</template>
<style scoped>
.account h1{font-size:clamp(24px,1.3rem + 1vw,32px);margin:0 0 8px;letter-spacing:-.02em}
.hint{color:var(--muted);margin:0 0 36px}
.input-wrap{display:flex;align-items:center;position:relative}
.input-wrap>svg{position:absolute;left:16px;color:var(--muted);pointer-events:none}
.input-wrap svg{width:18px;height:18px}
.input-wrap input{padding:12px 44px;height:48px;font-size:16px;border-color:#a7b6be}
.input-wrap input:focus{outline:2px solid var(--accent);outline-offset:0;border-color:transparent}
.eye{position:absolute;right:0;display:grid;place-items:center;width:48px;height:48px;color:var(--secondary);border:0;background:none;cursor:pointer}
.eye:hover{color:var(--accent)}
.account .primary{width:100%;min-height:48px;font-size:16px;font-weight:500;margin-top:32px}
</style>
