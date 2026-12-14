import tailwind from "@tailwindcss/vite";
export default {
  plugins: [tailwind()],
  server: {
    watch: { ignored: ["**/src-tauri/**", "**/*.log"] },
    port: 1420,
    strictPort: true,
  },
};
