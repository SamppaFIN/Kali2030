import { createRoot } from 'react-dom/client';
import '@fontsource/familjen-grotesk/latin-400.css';
import '@fontsource/familjen-grotesk/latin-500.css';
import '@fontsource/familjen-grotesk/latin-600.css';
import '@fontsource/familjen-grotesk/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import './style/shell.css';
import './style/apps.css';
import { autosave, load } from './persist';
import App from './shell/App';

// If the database is slow or blocked, start with a fresh workspace instead of a blank page.
void Promise.race([load(), new Promise((r) => setTimeout(r, 2500))]).then(() => {
  autosave();
  createRoot(document.getElementById('root')!).render(<App />);
});
