import { createRoot } from 'react-dom/client';
import { AppProvider } from './context/AppContext';
import { Router } from './lib/router';
import App from './App';
import './styles/tokens.css';
import './styles/app.css';
import './styles/mobile.css';
import './styles/demo.css';
import './styles/motion.css';
createRoot(document.getElementById('root')).render(
  <Router>
    <AppProvider>
      <App />
    </AppProvider>
  </Router>,
);
