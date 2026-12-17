import { createRouter, createWebHashHistory } from 'vue-router';
import { Collection, User, Box, Tickets, Lock } from '@element-plus/icons-vue';

export const pages = [
  {
    path: '/library',
    name: '谱库工作台',
    meta: { icon: Collection },
    component: () => import('./features/library/WorkspacePage.vue')
  },
  {
    path: '/customers',
    name: '客户账号',
    meta: { icon: User },
    component: () => import('./features/customers/CustomersPage.vue')
  },
  {
    path: '/delivery',
    name: '客户交付',
    meta: { icon: Box },
    component: () => import('./features/delivery/DeliveryAdmin.vue')
  },
  {
    path: '/operations',
    name: '任务与审计',
    meta: { icon: Tickets },
    component: () => import('./features/operations/OperationsPage.vue')
  },
  {
    path: '/password',
    name: '修改密码',
    meta: { icon: Lock },
    component: () => import('./features/auth/PasswordPage.vue')
  }
];

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    ...pages,
    {
      path: '/library/:libraryId/compounds/:id',
      name: '化合物详情',
      meta: { section: '/library' },
      component: () => import('./features/library/CompoundPage.vue')
    },
    { path: '/:pathMatch(.*)*', redirect: '/library' }
  ],
  scrollBehavior(to, from, saved) {
    if (to.path === from.path) return false;
    return saved ?? { top: 0 };
  }
});

router.afterEach((to) => {
  document.title = `${String(to.name)} · MasspecLib2`;
});
