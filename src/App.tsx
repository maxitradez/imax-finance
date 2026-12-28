import type { Theme } from './settings/types';
import { MAXIWEALTHDashboard } from './components/generated/MAXIWEALTHDashboard';

let theme: Theme = 'light';

function App() {
  function setTheme(theme: Theme) {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  setTheme(theme);

  return (
    <>
      <MAXIWEALTHDashboard />
    </>
  ); // %EXPORT_STATEMENT%
}

export default App;
