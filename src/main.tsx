import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './styles.css'
import App from './App'

const root = document.getElementById('root')!
if (window.top === window.self) createRoot(root).render(<App />)
else root.textContent = 'Öppna Victor i en egen flik för att fortsätta.'
