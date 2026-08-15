import React, { useState } from 'react';
import { WishlistProvider } from './context/WishlistContext';
import StoreFront from './pages/StoreFront';
import Wishlist from './pages/Wishlist';

function App() {
  const [currentPage, setCurrentPage] = useState('store');

  return (
    <WishlistProvider>
      {currentPage === 'store' && <StoreFront onNavigate={setCurrentPage} />}
      {currentPage === 'wishlist' && <Wishlist onNavigate={setCurrentPage} />}
    </WishlistProvider>
  );
}

export default App;
