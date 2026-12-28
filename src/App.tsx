import type { Theme } from "./settings/types";
import { AuthGate } from "./auth/AuthGate";
import { MAXIWEALTHDashboard } from "./components/generated/MAXIWEALTHDashboard";

let theme: Theme = "dark";

function App() {
  function setTheme(nextTheme: Theme) {
    if (nextTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }

  setTheme(theme);

  return (
    <AuthGate>
      <MAXIWEALTHDashboard />
    </AuthGate>
  );
}

export default App;
