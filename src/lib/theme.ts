export type Theme = "light" | "dark" | "system";
export const isTheme = (value: unknown): value is Theme => value === "light" || value === "dark" || value === "system";
// Fixed source, no user interpolation. Apply before paint to avoid a light flash.
export const themeBootstrap = `(function(){try{var t=localStorage.getItem('piso-theme');if(t!=='light'&&t!=='dark'&&t!=='system')t='light';document.documentElement.dataset.preference=t;document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t}catch(e){}})();`;
