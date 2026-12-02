import { Button, Image } from "@heroui/react";
import { Moon, Sun } from "lucide-react";
import type React from "react";
import { useTheme } from "~utils/theme";

const Header: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85">
      <div className="flex items-center justify-between w-full max-w-6xl px-4 mx-auto h-14">
        <div className="flex items-center gap-2.5">
          <Image src={chrome.runtime.getURL("assets/icon.png")} alt="logo" className="w-8 h-8 rounded-lg" />
          <h1 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {chrome.i18n.getMessage("optionsTitle")}
          </h1>
        </div>
        <div className="flex items-center gap-1">
          <Button
            isIconOnly
            size="sm"
            variant="light"
            onPress={toggleTheme}
            aria-label={chrome.i18n.getMessage(isDark ? "themeSwitchToLight" : "themeSwitchToDark")}
            className="text-slate-600 dark:text-slate-300"
            startContent={isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          />
        </div>
      </div>
    </header>
  );
};

export default Header;
