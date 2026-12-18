<script setup lang="ts">
import PageHeader from '../../components/PageHeader.vue';
import { ElMessage } from 'element-plus';
import AccountForm from './AccountForm.vue';
import { clear } from '../../api/http';
function complete() {
  clear();
  ElMessage.success('密码已更新，请重新登录');
}
</script>
<template>
  <PageHeader title="修改密码" description="保存后将退出当前会话，请使用新密码重新登录"/>
  <AccountForm change @done="complete" />
</template>
