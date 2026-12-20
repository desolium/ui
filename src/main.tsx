import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist/index.css'
import '@fontsource-variable/geist-mono/index.css'
import './kit/styles.css'; import './site/site.css'; import './site/gallery.css'
import App from './site/App'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
