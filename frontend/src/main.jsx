import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';
import { ActingAsProvider } from './context/ActingAsContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ActingAsProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </ActingAsProvider>
    </BrowserRouter>
  </StrictMode>,
);
