// Quasar · designed and built by Haze
import './lib/feedback'          // first: it watches every save the app sends
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router'

/* the preview build routes on the hash so it runs from any folder or link */
const Router = import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './lib/auth'
import { applyNavTone, applyTheme, readNavTone, readTheme } from './lib/theme'
import { AskHost } from './components/Ask'
import { ToastHost } from './components/Toast'
import { CelebrateHost } from './components/Celebrate'
import { Watermark } from './components/Watermark'
import { Boot } from './components/LoadingPage'
import App from './App'
import { sign } from './lib/signature'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/mark.css'
import './styles/motion.css'
import './styles/patterns.css'
import './styles/density.css'

applyTheme(readTheme())
applyNavTone(readNavTone())
sign()
const queries = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <Router>
        <AuthProvider>
          <App />
          <AskHost />
          <ToastHost />
          <CelebrateHost />
          <Watermark />
          <Boot />
        </AuthProvider>
      </Router>
    </QueryClientProvider>
  </StrictMode>,
)
