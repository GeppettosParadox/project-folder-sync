# UI/UX specification — Command Carbon
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

## Principles

Keep a technical workspace readable, predictable and safe. Reveal the next meaningful action rather than ornamental UI. Show source/destination direction, risk and actual observed state. Use color with explicit labels; prioritize keyboard access. The current implementation is a responsive HTML/CSS/JS application presented in a browser or Electron.

## Visual tokens

| Token | Dark value | Usage |
|---|---|---|
| Carbon background | #080B0F | Application canvas |
| Panel | #111720 | Navigation, dialogs, cards |
| Raised | #191F28 | Inputs, endpoints, controls |
| Line | #2A3442 | Borders, separators |
| Strong line | #465569 | Inputs and secondary controls |
| Text | #E6ECF3 | Main type |
| Muted | #A4B1C0 | Secondary labels |
| Blue | #407BFF | Primary action border, interaction |
| Blue action | #245EDB | Primary button fill |
| Cyan | #38D8FF | Active transfer and folder cues |
| Green | #45C98A | Positive status |
| Amber | #F1B85C | Pending/review |
| Violet | #A78BFA | Conflict/rename status |
| Red | #F07878 | Errors/removal |
| Radius | 5px (typical) | Sharp, subtle rounding |

System UI fonts include Segoe UI; file paths and hashes use monospace (Cascadia Code, Consolas, SFMono-Regular fallback). Typography is rem-based for text scale. A separate light token set exists; theme can track the OS. Action accent options: blue/cyan/violet. Semantic status colors should remain independent of accent preference.

## Responsive behavior

| Width (CSS pixels) | Intended shell |
|---|---|
| 1440+ | 208px navigation, fluid workspace and activity column |
| 1121–1439 | 64px icon rail; fluid workspace and activity |
| 701–1120 | Icon rail; activity below workspace |
| <=700 | Compact horizontal/wrapping navigation; single-column workspace |
| Project card container <=560 | Local/cloud endpoint stack, two-column metrics |
| <=650 / <=480 | Stacked settings paths and controls; narrow exclusion/hash grids |

Desktop native window can resize/maximize/minimize, with requested min 360×300 DIP. DIP and CSS px are not physical monitor pixels; OS scale and browser zoom affect layout. User-adjustable content density compact/comfortable/spacious and text scaling 90/100/110/125%; native/browser zoom menu operates separately.

## Screen inventory

| Screen | Content and actions |
|---|---|
| Dashboard | linked count, busy count, review count, search by name or paths, active cards, archived links, latest activity |
| Link / project settings modal | name, two existing paths, independent modes, hydration consent, interval, rename/removal flags, exclusions |
| Exclusions | five expandable categories; per-rule/group selections; Recommended, Select all, Clear all; custom exact names; secret warning |
| Review | direction/action filters, path search, counts, hashes and pagination; apply only current plan, individual conflict/path controls |
| Compare | two-column line LCS result, line numbers, changed/end-of-line markers, changed-only view, explicit version choice |
| Activity & recovery | persisted events/history, recovery versions, search/filter, page controls, recover-to-separate path |
| Storage analytics | included/excluded logical bytes and counts per endpoint, grouped excluded footprint, partial-scan warning |
| Appearance | theme, density, text scale, accent; live preview; save or cancel/revert; reset defaults |
| Confirmation | concise consequence-driven approval before apply/watch/manual conflict/path change/recovery |
| Desktop close prompt | when tray exists, keep running, quit or cancel; quit waits for operations |

## State and feedback

Idle without preview → Preview; ready → Apply or Watch; active operations → report status, stop where supported. Setup required if local Stream or cloud Stream without consent. Review badges distinguish conflicts, missing files, blocked path collisions and reviewed renames/removals. Filters show explicit labels. Counts are observed plan metrics, not remote cloud transfer completion. Connection errors must not present as synchronized success; preview is invalidated after settings or manual change.

## Dialog scroll treatment

The modal surfaces and nested review/comparison areas hide the visible scrollbar with `scrollbar-width:none` and WebKit fallback while retaining `overflow:auto`. Nested results are labeled keyboard focusable regions, with explicit focus indication. Main dashboard/activity scrollbar behavior is not globally changed. Use native dialog focus management, Escape/close controls, accessible names, labels and unobstructed submit controls. Scroll behavior should be tested with mouse wheel, trackpad, touch and keyboard (Page Down, Tab) at short window heights and every theme/scale.

## Accessibility and usability acceptance

- Focus order, visible focus, native controls/forms, keyboard navigation and cancel behavior.
- Status text with colors; measure contrast for dark/light plus accent variants. No formal compliance claim.
- Text scaling, reduced-motion and forced-color rules; verify actual browser/OS rendering.
- No horizontal overflow for typical project cards, settings dialogs or review content at target widths; long unbroken paths wrap.
- Test using Windows scaling, 4K/high DPI, screen reader and keyboard-only flows. Native tray accessibility and context menu testing pending.
- User previously provided Windows 11 screenshots verifying the older browser dashboard; v0.11 native acceptance and test matrix remain outstanding.

## Design documentation artifacts

The UI concept graphics from the design phase can supplement a portfolio, but should be labeled concepts rather than screenshots of all implemented screens. Use the real UI for validated findings. The project did not conduct a formal accessibility audit or representative user research; proposed acceptance criteria remain future validation.
