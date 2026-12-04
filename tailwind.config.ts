import designTokens from "./replica/design/tailwind.config";

const config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: designTokens.theme,
  plugins: []
};

export default config;
