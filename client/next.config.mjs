/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow accessing the dev server from this LAN device.
  allowedDevOrigins: ["192.168.0.200"],
};

export default nextConfig;
