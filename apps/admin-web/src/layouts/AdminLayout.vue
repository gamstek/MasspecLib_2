<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { SwitchButton, Expand } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { pages } from '../router';
import { account, call, clear } from '../api/http';
import Brand from './Brand.vue';

const expanded = ref(false);
const route = useRoute();
const listPath = ref('/library');
watch(
  () => route.fullPath,
  () => {
    expanded.value = false;
    if (route.path === '/library') listPath.value = route.fullPath;
  },
  { immediate: true }
);
async function logout() {
  try {
    await call('POST', '/logout', {});
  } catch {
    ElMessage.warning('未能确认退出，请检查连接后重试');
    return;
  }
  clear();
}
</script>
<template>
  <div class="shell">
    <header class="rail">
      <Brand />
      <button
        type="button"
        class="control expand"
        aria-controls="primary"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <Expand />
        菜单
      </button>
      <nav id="primary" :class="{ expanded }" aria-label="管理功能">
        <RouterLink
          v-for="page in pages"
          :key="page.path"
          :to="
            page.path !== '/library'
              ? page.path
              : route.meta.section === '/library'
                ? { path: page.path, query: route.query }
                : listPath
          "
          :class="{ 'section-active': route.meta.section === page.path }"
          :aria-current="route.meta.section === page.path ? 'location' : undefined"
          @click="expanded = false"
        >
          <component :is="page.meta.icon" aria-hidden="true" />
          {{ page.name }}
        </RouterLink>
      </nav>
      <div class="profile">
        <span class="avatar" aria-hidden="true">
          {{ account?.username.charAt(0).toUpperCase() }}
        </span>
        <div>
          <strong>{{ account?.username }}</strong>
          <small>企业登录</small>
        </div>
        <button
          class="control logout"
          :aria-label="`退出 ${account?.username}`"
          title="退出登录"
          @click="logout"
        >
          <SwitchButton />
        </button>
      </div>
    </header>
    <main class="admin-main">
      <RouterView v-slot="{ Component }">
        <KeepAlive include="WorkspacePage"><component :is="Component" /></KeepAlive>
      </RouterView>
    </main>
  </div>
</template>
<style scoped>
.shell {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  min-height: 100dvh;
}
.rail {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  padding: 24px 16px;
  height: 100dvh;
  overflow: auto;
  background: white;
  border-right: 1px solid var(--border);
}
.brand {
  margin: 0 8px 40px;
}
nav {
  display: grid;
  gap: 4px;
}
nav a,
.logout {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 12px;
  min-height: 36px;
  text-decoration: none;
  font-weight: 500;
  color: var(--secondary);
  border-radius: 8px;
}
nav a:hover {
  background: var(--canvas);
}
nav a.router-link-exact-active,
nav a.section-active {
  background: var(--accent);
  color: white;
  font-weight: 600;
}
nav a.router-link-exact-active::after,
nav a.section-active::after {
  content: '';
  margin-inline-start: auto;
  width: 6px;
  height: 6px;
  border-top: 2px solid;
  border-right: 2px solid;
  transform: rotate(45deg);
}
nav a {
  min-height: 42px;
  transition:
    background-color 0.15s,
    color 0.15s;
}
nav a:focus-visible {
  outline-offset: 3px;
}
@media (forced-colors: active) {
  nav a.router-link-exact-active,
  nav a.section-active {
    outline: 2px solid Highlight;
  }
}
nav svg,
button svg {
  width: 18px;
  height: 18px;
}
.profile {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  border-top: 1px solid var(--border);
  padding-top: 16px;
  margin-top: auto;
}
.profile strong,
.profile small {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.profile small {
  font-size: 12px;
  color: var(--muted);
}
.avatar {
  display: grid;
  place-items: center;
  background: var(--selected);
  color: var(--accent);
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 16px;
  font-weight: 600;
}
.logout {
  padding: 8px;
  border: 0;
  justify-content: flex-start;
}
.admin-main {
  min-width: 0;
  width: 100%;
  max-width: 1600px;
  margin-inline: auto;
  padding: 24px 32px;
}
.expand {
  display: none;
}
@media (max-width: 900px) {
  .profile {
    display: block;
    margin: 0;
    border: 0;
    padding: 0;
  }
  .profile > div,
  .avatar {
    display: none;
  }
  .shell {
    display: block;
  }
  .rail {
    height: auto;
    position: relative;
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    padding: 12px;
    gap: 8px;
  }
  .brand {
    margin: 0 auto 0 0;
  }
  .logout {
    margin: 0;
  }
  .expand {
    display: inline-flex;
  }
  nav {
    display: none;
    width: 100%;
    order: 1;
  }
  nav.expanded {
    display: grid;
  }
  .admin-main {
    padding: 16px;
  }
}
</style>
