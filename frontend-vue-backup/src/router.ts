import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/products' },
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
    { path: '/products', name: 'products', component: () => import('./views/ProductList.vue') },
    { path: '/products/new', name: 'product-new', component: () => import('./views/ProductEdit.vue') },
    { path: '/products/:id', name: 'product', component: () => import('./views/ProductDetail.vue'), props: (r) => ({ id: Number(r.params.id) }) },
    { path: '/products/:id/edit', name: 'product-edit', component: () => import('./views/ProductEdit.vue'), props: (r) => ({ id: Number(r.params.id) }) },
    { path: '/queue', name: 'queue', component: () => import('./views/ReviewQueue.vue') },
    { path: '/scripts/:id', name: 'script', component: () => import('./views/ScriptReview.vue'), props: (r) => ({ id: Number(r.params.id) }) },
    { path: '/compare', name: 'compare', component: () => import('./views/CompareView.vue') },
    { path: '/models', name: 'models', component: () => import('./views/ModelsView.vue') },
    { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue') },
  ],
})
