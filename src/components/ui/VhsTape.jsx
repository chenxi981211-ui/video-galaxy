import React from 'react';
import { motion } from 'framer-motion';

export default function VhsTape({ movie, onSelect }) {
  return (
    <div className="relative w-64 h-96 perspective-1000 group">
      
      {/* 
        The Cardboard Slipcase (Stays still)
        Tilts slightly on hover.
      */}
      <motion.div
        className="absolute inset-0 w-full h-full preserve-3d cursor-pointer z-10"
        whileHover={{ rotateX: 5, rotateY: 5, rotateZ: -1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        onClick={() => onSelect && onSelect(movie)}
      >
        {/* Front Cover (Box Art) */}
        <div className="absolute inset-0 backface-hidden bg-[#F4F1EA] rounded-sm shadow-2xl overflow-hidden edge-wear">
          {/* Base Image */}
          <img 
            src={movie.poster_path || "https://images.unsplash.com/photo-1626814026160-2237a95fc5a0?q=80&w=1000&auto=format&fit=crop"} 
            alt={movie.title}
            className="absolute inset-0 w-full h-full object-cover mix-blend-multiply opacity-90"
          />
          
          {/* Cardboard Texture & Satin Finish Overlays */}
          <div className="absolute inset-0 texture-cardboard pointer-events-none"></div>
          <div className="absolute inset-0 texture-satin pointer-events-none"></div>

          {/* Title Text (Ink Bleed) */}
          <div className="absolute bottom-12 left-0 right-0 text-center px-4">
            <h3 className="ink-bleed text-[2.5rem] leading-none text-[#F4F1EA] mix-blend-exclusion uppercase tracking-tighter drop-shadow-md">
              {movie.title}
            </h3>
          </div>

          {/* Stickers */}
          {/* Be Kind Rewind */}
          <div className="absolute top-4 right-4 bg-[#FFEA00] text-[#1A1A1A] text-[0.6rem] font-black px-2 py-2 rounded-full transform rotate-12 shadow-sm border border-black/10 w-12 h-12 flex items-center justify-center text-center leading-tight">
            BE KIND<br/>REWIND
          </div>
          
          {/* Price Tag */}
          <div className="absolute bottom-4 left-4 bg-[#FF5722] text-[#F4F1EA] text-[0.65rem] font-bold px-2 py-1 transform -rotate-6 shadow-sm font-sans tracking-tight">
            $1.99<br/>2-DAY
          </div>

          {/* Barcode Property Sticker */}
          <div className="absolute bottom-2 right-2 bg-white/90 text-black text-[0.5rem] p-1 shadow-sm font-sans flex flex-col items-center border border-black/20 transform rotate-2">
            <span className="mb-0.5 opacity-70">PROP. OF CINEVAULT</span>
            <div className="w-full h-4 bg-black/80 flex justify-between space-x-[1px]">
              {/* Fake barcode lines */}
              {[...Array(12)].map((_, i) => (
                <div key={i} className="h-full bg-white" style={{ width: `${Math.random() * 2 + 1}px` }}></div>
              ))}
            </div>
          </div>
        </div>

        {/* The Spine (Left side) */}
        <div className="absolute top-0 left-0 w-12 h-full bg-[#1A1A1A] origin-left transform -rotate-y-90 edge-wear flex flex-col items-center justify-between py-6 shadow-[inset_-2px_0_5px_rgba(0,0,0,0.5)]">
          {/* Texture on Spine */}
          <div className="absolute inset-0 texture-cardboard pointer-events-none"></div>
          
          {/* Fake Studio Logo */}
          <div className="text-[#F4F1EA] text-[0.5rem] font-black tracking-widest uppercase border-b-2 border-t-2 border-[#F4F1EA] py-1">
            C.V.H.V
          </div>

          {/* Spine Title */}
          <h3 className="text-[#F4F1EA] font-sans font-bold text-lg whitespace-nowrap transform -rotate-90 tracking-widest w-[200px] text-center ink-bleed opacity-90 drop-shadow-[0_0_2px_rgba(255,255,255,0.3)]">
            {movie.title}
          </h3>

          {/* Catalog Number */}
          <div className="text-[#F4F1EA] text-[0.5rem] font-sans opacity-70">
            VHS<br/>90210
          </div>
        </div>
      </motion.div>
    </div>
  );
}
