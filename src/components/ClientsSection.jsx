"use client";

import React, { useRef } from 'react';
import Image from 'next/image';
import { motion, useScroll, useTransform } from 'framer-motion';

const collaborations = [
  {
    id: 1,
    brand: "MERZ AESTHETICS",
    subtitle: "XPERIENCE+ 2.0",
    title: "Reinvented Patient Loyalty Program",
    description: "Our team had the opportunity to contribute to Knight Riders by animating a key segment of the film. Following our experience at Perumal, Aadu 3, this project marks our first credited work to reach theatres.",
    image: "/collabrations/1st.jpg",
    color: "#0d112d"
  },
  {
    id: 2,
    brand: "L'ORÉAL PARIS",
    subtitle: "VIRTUAL TRY-ON",
    title: "AI-Powered Beauty Experience",
    description: "Our team delivered the AI pre-visualization for Aadu 3. Building on our early workflows, this project marks a definitive milestone—translating digital character blueprints, costumes, and environments directly onto the big screen.",
    image: "/collabrations/aadu1.png",
    color: "#1a0b0b"
  },
  {
    id: 3,
    brand: "PORSCHE",
    subtitle: "DRIVING EMOTION",
    title: "Interactive Brand Narrative",
    description: "Our team had the opportunity to contribute to the official promotional campaign for The Black Phone 2 streaming on JioHotstar. We developed dynamic visual elements for the launch, marking a significant milestone in our portfolio.",
    image: "/collabrations/phonebook2.jpg",
    color: "#0f0f0f"
  },
  {
    id: 4,
    brand: "SAMSUNG",
    subtitle: "GALAXY AI",
    title: "The Future of Connectivity",
    description: "We reached a massive milestone at Kanavu Kadha, crossing 100K subscribers and bringing home our official YouTube Silver Play Button. Scaling our community and whimsical digital art to this level marks a proud new chapter in our creative journey.",
    image: "/collabrations/yt100.jpeg",
    color: "#0b1a2e"
  }
];

const ClientsSection = () => {
  const containerRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"]
  });

  // Zoom progress: 0 to 0.3 (zoom), then reveal heading and cards
  const scale = useTransform(scrollYProgress, [0, 0.04, 0.3], [1, 1, 55]);

  // Opacity for the kanavukadha heading
  const textOpacity = useTransform(scrollYProgress, [0.24, 0.3], [1, 0]);

  // Set display to none after text has fully zoomed/faded out to prevent browser layout and composition lag
  const display = useTransform(scrollYProgress, (pos) => pos >= 0.3 ? "none" : "flex");

  return (
    <section
      ref={containerRef}
      id="projects"
      className="relative z-10 w-full pointer-events-none"
      style={{ marginTop: '-35vh' }}
    >
      {/* ── Sticky Animation Layer ── */}
      <div className="sticky top-0 w-full h-screen overflow-hidden flex items-end justify-center pb-10 md:pb-16 pointer-events-none select-none">

        {/* Massive Zooming Heading Wrapper */}
        <motion.div
          className="inline-flex items-center justify-center"
          style={{
            scale,
            transformOrigin: '77.5% 65%',
            opacity: textOpacity,
            display,
          }}
        >
          <h2
            className="whitespace-nowrap leading-none font-black tracking-tighter"
            style={{
              fontSize: 'clamp(72px, 14vw, 240px)',
              fontFamily: '"Inter", "Elms Sans", sans-serif',
              textTransform: 'lowercase',
              color: '#bc3ad6',
            }}
          >
            kanavukadha
          </h2>
        </motion.div>

      </div>

      {/* ── Collaborations Cards Layer ── */}
      <div
        className="relative z-20 w-full flex flex-col gap-[20vh] bg-black pointer-events-auto"
        style={{ marginTop: '150vh', paddingBottom: '20vh' }}
      >
        {/* Collaborations Heading - Scrolls up naturally into the black void */}
        <div className="w-full flex justify-center items-center pt-32 pb-16 site-container">
          <h3 className="text-white text-5xl md:text-7xl font-montserrat font-medium tracking-tight drop-shadow-md" style={{ color: '#ffffff' }}>
            Benchmarks
          </h3>
        </div>
        {collaborations.map((collab, index) => (
          <div
            key={collab.id}
            className={`site-container flex flex-col md:flex-row items-center justify-between gap-8 md:gap-12 lg:gap-16 ${index % 2 !== 0 ? 'md:flex-row-reverse' : ''}`}
          >
            {/* Description Side (Left or Right) */}
            <div className="w-full md:w-[32%] lg:w-[30%] flex flex-col justify-center">
              <p className="text-white text-xl md:text-2xl lg:text-3xl font-light leading-snug tracking-tight opacity-90" style={{ fontFamily: 'var(--font-sans, sans-serif)' }}>
                {collab.description}
              </p>
            </div>

            {/* Card Center */}
            <div
              className="w-full md:w-[420px] lg:w-[460px] max-w-[500px] aspect-[4/5.5] rounded-[3rem] p-8 md:p-10 flex flex-col justify-end relative shadow-2xl transition-transform duration-700 hover:scale-[1.02] overflow-hidden shrink-0"
              style={{ background: `linear-gradient(145deg, ${collab.color} 0%, #050505 100%)` }}
            >
              {/* Full-bleed Background Image */}
              <div className="absolute inset-0 w-full h-full z-0">
                <Image
                  src={collab.image}
                  alt={collab.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 460px"
                  className="object-cover"
                />
                {/* Gradient overlay for text readability */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/40"></div>
              </div>

              {/* Subtle glass overlay highlight */}
              <div className="absolute inset-0 bg-gradient-to-tr from-white/10 to-transparent opacity-30 pointer-events-none z-20" />
            </div>

            {/* Empty space on the other side to keep card perfectly centered in the layout */}
            <div className="hidden md:block w-full md:w-[32%] lg:w-[30%]"></div>
          </div>
        ))}
      </div>



    </section>
  );
};

export default ClientsSection;
