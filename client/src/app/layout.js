import localFont from "next/font/local";
import "./globals.css";
import "@stream-io/video-react-sdk/dist/css/styles.css";
import { SessionProvider } from "@/components/auth/SessionProvider";
import { SocketProvider } from "@/app/providers/SocketProvider";
import { CallingProvider } from "@/app/providers/CallingProvider";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata = {
  title: "GlassChat — Conversations, with clarity",
  description: "A private, thoughtful space for your conversations.",
  applicationName: "GlassChat",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-lg-theme="dark" data-lg-mode="clear">
      <body className={geistSans.variable + " " + geistMono.variable}>
        <SessionProvider><SocketProvider><CallingProvider>{children}</CallingProvider></SocketProvider></SessionProvider>
      </body>
    </html>
  );
}
