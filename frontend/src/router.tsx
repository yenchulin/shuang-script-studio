import type { ComponentType } from 'react'
import { createBrowserRouter, redirect, useParams } from 'react-router'
import App from './App'

const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default })

// Pages that take an id get it as a prop, and remount when it changes so no state leaks between records.
const pageWithId = (load: () => Promise<{ default: ComponentType<{ id: number }> }>) => async () => {
  const Page = (await load()).default
  return {
    Component: function PageWithId() {
      const id = Number(useParams().id)
      return <Page key={id} id={id} />
    },
  }
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    hydrateFallbackElement: <></>,
    children: [
      { index: true, element: null, loader: () => redirect('/products') },
      { path: 'login', lazy: page(() => import('./views/LoginView')) },
      { path: 'products', lazy: page(() => import('./views/ProductList')) },
      { path: 'products/new', lazy: page(() => import('./views/ProductEdit')) },
      { path: 'products/:id', lazy: pageWithId(() => import('./views/ProductDetail')) },
      { path: 'products/:id/edit', lazy: pageWithId(() => import('./views/ProductEdit')) },
      { path: 'queue', lazy: page(() => import('./views/ReviewQueue')) },
      { path: 'scripts/:id', lazy: pageWithId(() => import('./views/ScriptReview')) },
      { path: 'compare', lazy: page(() => import('./views/CompareView')) },
      { path: 'models', lazy: page(() => import('./views/ModelsView')) },
      { path: 'settings', lazy: page(() => import('./views/SettingsView')) },
      { path: '*', element: null },
    ],
  },
])
