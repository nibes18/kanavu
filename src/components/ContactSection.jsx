"use client";

import React from 'react';

const ContactSection = () => {
  return (
    <>
      <section id="contact" className="relative z-10 w-full pt-28 pb-12 overflow-hidden bg-black">

        <div className="site-container relative z-10">

          {/* ── Contact Info ── */}
          <div className="max-w-2xl">
            <h2 className="text-white text-4xl sm:text-5xl md:text-6xl lg:text-[4rem] font-montserrat font-medium tracking-tight mb-6 leading-none">
              Let&apos;s create <br className="hidden sm:block" /> the extraordinary.
            </h2>
            <p className="text-[#A1A1AA] text-base md:text-lg font-light max-w-md leading-relaxed mt-6" style={{ fontFamily: 'var(--font-sans, sans-serif)' }}>
              Whether you have a clear vision or need a creative partner to discover it, we&apos;re ready to build something remarkable together.
            </p>
          </div>

      </div>
    </section>
    </>
  );
};

export default ContactSection;
