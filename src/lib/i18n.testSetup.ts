import { LANGS, loadTexts } from './i18n';

// The app loads the texts of the language it shows before it renders; unit tests read texts in any language at once.
await Promise.all(LANGS.map((l) => loadTexts(l.id)));
