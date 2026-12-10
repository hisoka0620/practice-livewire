import "./push";
import calendar from "./calendar";
import deadlineInput from "./deadline";
import "tippy.js/dist/tippy.css"; // optional for styling
import "tippy.js/animations/scale.css";

// Livewire's URL tracker rewrites `?page[]=3` to `?page.=3` instead of
// dropping it. Remove array-style and dot-suffixed parameters before
// Livewire boots so invalid values fall back to the screen defaults
// (requirements §5.3).
const url = new URL(window.location.href);
const malformedKeys = [...url.searchParams.keys()].filter(
    (key) => key.includes("[") || key.includes("]") || key.endsWith("."),
);

if (malformedKeys.length > 0) {
    malformedKeys.forEach((key) => url.searchParams.delete(key));
    window.history.replaceState(window.history.state, "", url);
}

// Register Alpine components before Livewire auto-starts
document.addEventListener("livewire:init", () => {
    window.Alpine.data("taskCalendar", calendar);
    window.Alpine.data("taskDeadlineInput", deadlineInput);
});
