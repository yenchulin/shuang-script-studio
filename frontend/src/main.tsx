import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { RouterProvider } from 'react-router/dom'
import { setNavigate } from './navigation'
import { router } from './router'
import { api } from './service/api'
import { store } from './store'
import './style.css'

setNavigate((to) => router.navigate(to))

api.setUnauthorizedHandler(() => {
  const { pathname, search, hash } = router.state.location
  if (pathname !== '/login') {
    router.navigate(`/login?next=${encodeURIComponent(pathname + search + hash)}`)
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  </StrictMode>,
)
