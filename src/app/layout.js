import { Geist, Geist_Mono, Playfair_Display, Outfit, Montserrat, Unbounded, League_Spartan, Anton } from "next/font/google";
import "./globals.css";
import Preloader from "@/components/Preloader";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  preload: false, // used in a few places only; fetched when needed
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
const playfair = Playfair_Display({
  preload: false, // used in a few places only; fetched when needed
  variable: "--font-playfair",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

const unbounded = Unbounded({
  preload: false, // used in a few places only; fetched when needed
  variable: "--font-unbounded",
  subsets: ["latin"],
});

const leagueSpartan = League_Spartan({
  preload: false, // used in a few places only; fetched when needed
  variable: "--font-league-spartan",
  subsets: ["latin"],
});

// Thin, wide, techno-geometric display face for the screen titles
const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
});

export const metadata = {
  title: "Kanavu Kadha — Kerala's First AI-Powered Advertising Agency",
  description: "Kanavu Kadha specializes in AI video production, AI-generated ads, and cinematic brand storytelling in India.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} ${outfit.variable} ${montserrat.variable} ${unbounded.variable} ${leagueSpartan.variable} ${anton.variable} antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Elms+Sans:ital,wght@0,100..900;1,100..900&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Preloader />
        {children}
      </body>
    </html>
  );
}
