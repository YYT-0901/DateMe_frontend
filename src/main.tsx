import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/press-start-2p/latin-400.css'
import { App } from './app/App'
import { I18nProvider } from './lib/i18n'
import './styles/tokens.css'
import './styles/base.css'
import './styles/workspace.css'
import './styles/auth.css'
import './styles/calendar.css'
import './styles/records.css'
import './styles/settings.css'
import './styles/assistant.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
)
