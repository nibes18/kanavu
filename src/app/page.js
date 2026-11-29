import Layout from "@/components/Layout";
import FinaleOverlay from "@/components/FinaleOverlay";
import Sec2Background from "@/components/Sec2Background";
import AboutUs from "@/components/AboutUs";
import VerticalImageStack from "@/components/VerticalImageStackWrapper";
import OurTeam from "@/components/OurTeam";
import OrbSection from "@/components/OrbSection";
import ClientsSection from "@/components/ClientsSection";
import ContactSection from "@/components/ContactSection";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <Layout>
      <Sec2Background />
      {/* ── Section 1: Hero / Fly-through ──
          This section's 100vh height drives the animation.
          The 3D logo + starfield are the focus; HTML is kept clean. */}
      <section
        id="hero"
        className="relative min-h-screen"
      />

      {/* ── Section 2: Infinite Nebula Corridor (5 Screens) ──
          500vh gives each video screen an automated step stop with
          buttery-smooth gliding transitions between screens. */}
      <section
        id="nebula"
        className="nebula-section"
        style={{ minHeight: "500vh", position: "relative" }}
      >

      </section>

      {/* ── Section 4: Finale ──
          150vh gives the camera enough scroll runway to decelerate.
          Camera slows down, tilts upward into open nebula sky.
          Logo reappears at elegant scale, CTA + nav bar fade in. */}
      <section
        id="finale"
        style={{ minHeight: "150vh", position: "relative" }}
      >
        <FinaleOverlay />
      </section>

      {/* ── Section 5: About Us ── */}
      <AboutUs />

      {/* ── Section 6: Vertical Image Stack Gallery ── */}
      <section
        id="work"
        className="relative z-10"
        style={{ background: "var(--background)" }}
      >
        <VerticalImageStack />
      </section>

      {/* ── Section 8: Interactive Orb ── */}
      <OrbSection />

      {/* ── Section 7: Our Team ── */}
      <OurTeam />

      {/* ── Section 8: Our Clients / Benchmarks ── */}
      <ClientsSection />

      {/* ── Section 9: Contact ── */}
      <ContactSection />

      <Footer />
    </Layout>
  );
}
