import React, { createContext, useContext } from "react";
import { Language, translations } from "../i18n/translations";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const PT_TRANSLATION_LOOKUP = (key: string): string => {
  const entry = translations[key];
  if (!entry) return key;
  return entry.pt || key;
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value: LanguageContextType = {
    language: "pt",
    setLanguage: () => undefined,
    t: PT_TRANSLATION_LOOKUP,
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage deve ser usado dentro de um LanguageProvider");
  }
  return context;
};
