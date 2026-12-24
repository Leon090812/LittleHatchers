import { createRouter, createWebHashHistory, createWebHistory } from 'vue-router'
import OverviewView from './views/OverviewView.vue'

export const router = createRouter({
  // 静态网站没有后台帮忙转到 index.html，用 # 路由，刷新子页面才不会 404
  history: import.meta.env.MODE === 'demo' ? createWebHashHistory() : createWebHistory(),
  scrollBehavior: (to, from, saved) => saved ?? { top: 0 },
  routes: [
    { path: '/', component: OverviewView, meta: { title: '孵蛋总览' } },
    { path: '/children', component: () => import('./views/ChildrenView.vue'), meta: { title: '小朋友' } },
    { path: '/children/:id', component: () => import('./views/ChildView.vue'), props: true, meta: { title: '孵蛋明细', back: '/children' } },
    { path: '/tasks', component: () => import('./views/TasksView.vue'), meta: { title: '任务' } },
    { path: '/phases', component: () => import('./views/PhasesView.vue'), meta: { title: '阶段' } },
    { path: '/phases/new', component: () => import('./views/PhaseFormView.vue'), meta: { title: '新建阶段', back: '/phases' } },
    { path: '/phases/:id', component: () => import('./views/PhaseFormView.vue'), props: true, meta: { title: '修改阶段', back: '/phases' } },
    { path: '/catalog', component: () => import('./views/CatalogView.vue'), meta: { title: '精灵图鉴' } },
    { path: '/skills/:spiritId(\\d+)', component: () => import('./views/SkillsView.vue'), props: true, meta: { title: '技能演示', back: '/catalog' } },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})
router.afterEach((to) => {
  document.title = `${to.meta.title ?? '精灵蛋'} · 精灵蛋`
})
