import { useMemo, useState } from "react";

const CATEGORIES = {
  Frontend: ["HTML", "CSS", "JavaScript", "React", "Angular", "Vue.js", "TypeScript", "Accessibility"],
  Backend: ["Node.js", "Express.js", "Python", "Java", "C#", "PHP", "REST API"],
  Database: ["MongoDB", "MySQL", "PostgreSQL", "Oracle", "Firebase", "SQL"],
  Testing: ["Manual Testing", "Selenium", "Cypress", "Jest", "API Testing"],
  "DevOps and Cloud": ["Docker", "Kubernetes", "AWS", "Azure", "CI/CD", "Git"],
  "Project Management and Design": ["Agile", "Scrum", "Jira", "Project Management", "UI/UX Design", "Figma"],
};

const ROLE_SUGGESTIONS = [
  { matches: ["backend", "server-side"], skills: ["Node.js", "Express.js", "REST API", "MongoDB", "MySQL", "PostgreSQL", "AWS", "Docker"] },
  { matches: ["frontend", "front-end", "mobile developer"], skills: ["HTML", "CSS", "JavaScript", "React", "TypeScript", "Accessibility", "UI/UX Design"] },
  { matches: ["qa", "quality assurance", "tester"], skills: ["Manual Testing", "API Testing", "Selenium", "Cypress", "Jest", "JavaScript"] },
  { matches: ["devops", "cloud engineer", "platform engineer"], skills: ["Docker", "Kubernetes", "AWS", "Azure", "CI/CD", "Git", "Terraform"] },
  { matches: ["security"], skills: ["OWASP", "Threat Modelling", "Penetration Testing", "Python", "Docker"] },
  { matches: ["data analyst", "data engineer", "analytics"], skills: ["SQL", "Python", "PostgreSQL", "MongoDB", "Power BI"] },
  { matches: ["ux", "ui designer", "product designer"], skills: ["UI/UX Design", "Figma", "UX Research", "Design Systems", "Accessibility"] },
  { matches: ["project manager", "product manager", "business analyst"], skills: ["Agile", "Scrum", "Jira", "Project Management", "SQL"] },
];

const EXPERIENCE_LEVELS = ["Beginner", "Intermediate", "Advanced"];
const skillKey = (name) => name.trim().toLowerCase();

function suggestionsFor(jobTitle) {
  const role = (jobTitle || "").toLowerCase();
  return ROLE_SUGGESTIONS.find(({ matches }) => matches.some((match) => role.includes(match)))?.skills || [];
}

export function SkillEditor({ skills = [], skillCatalog = [], jobTitle = "", onSave, saving = false, error = "" }) {
  const [selected, setSelected] = useState(() => new Map(skills.map((skill) => [skillKey(skill.name), skill])));
  const [customOptions, setCustomOptions] = useState([]);
  const [customName, setCustomName] = useState("");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");

  const categories = useMemo(() => {
    const grouped = Object.fromEntries(Object.entries(CATEGORIES).map(([name, names]) => [name, [...names]]));
    const standard = new Set(Object.values(CATEGORIES).flat().map(skillKey));
    const custom = [...new Map([...skillCatalog, ...customOptions, ...selected.values()].map((item) => {
      const name = typeof item === "string" ? item : item.name;
      return [skillKey(name), name];
    })).values()].filter((name) => !standard.has(skillKey(name)));
    if (custom.length) grouped.Custom = custom;
    const normalizedQuery = query.trim().toLowerCase();
    return Object.entries(grouped).map(([category, names]) => [
      category,
      normalizedQuery ? names.filter((name) => name.toLowerCase().includes(normalizedQuery)) : names,
    ]).filter(([, names]) => names.length);
  }, [skillCatalog, customOptions, selected, query]);

  const roleSuggestions = useMemo(() => suggestionsFor(jobTitle), [jobTitle]);

  const toggle = (name, checked) => {
    setMessage("");
    setSelected((current) => {
      const next = new Map(current);
      const key = skillKey(name);
      if (checked) next.set(key, next.get(key) || { name, experienceLevel: "Beginner" });
      else next.delete(key);
      return next;
    });
  };

  const addCustom = (event) => {
    event.preventDefault();
    const name = customName.trim();
    if (!name) return;
    if (name.length > 60) {
      setMessage("Use a skill name with 60 characters or fewer.");
      return;
    }
    const existingNames = [...Object.values(CATEGORIES).flat(), ...roleSuggestions, ...skillCatalog, ...customOptions, ...[...selected.values()].map((skill) => skill.name)];
    if (existingNames.some((item) => skillKey(item) === skillKey(name))) {
      setMessage("That skill is already available. Search for it above.");
      return;
    }
    setCustomOptions((current) => [...current, name]);
    toggle(name, true);
    setCustomName("");
  };

  const changeLevel = (name, experienceLevel) => {
    setMessage("");
    setSelected((current) => {
      const next = new Map(current);
      const key = skillKey(name);
      next.set(key, { ...next.get(key), experienceLevel });
      return next;
    });
  };

  const save = async () => {
    setMessage("");
    try {
      await onSave([...selected.values()]);
      setMessage("Skills saved.");
    } catch {
      // The parent shows the API error.
    }
  };

  return (
    <section className="space-y-4" aria-label="Edit skills">
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Selected skills <span className="font-normal text-muted-foreground">({selected.size})</span></p>
          {selected.size > 0 && <button type="button" onClick={() => setSelected(new Map())} className="text-xs text-muted-foreground underline">Clear all</button>}
        </div>
        {selected.size === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">No skills selected. Choose a suggestion or browse the categories below.</p>
        ) : (
          <div className="space-y-2">
            {[...selected.values()].map((skill) => (
              <div key={skillKey(skill.name)} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{skill.name}</span>
                <select
                  aria-label={`${skill.name} experience level`}
                  value={skill.experienceLevel}
                  onChange={(event) => changeLevel(skill.name, event.target.value)}
                  className="rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                >
                  {EXPERIENCE_LEVELS.map((level) => <option key={level}>{level}</option>)}
                </select>
                <button type="button" aria-label={`Remove ${skill.name}`} onClick={() => toggle(skill.name, false)} className="rounded px-2 py-1 text-sm text-muted-foreground hover:bg-muted">Remove</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {roleSuggestions.length > 0 && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
          <p className="text-sm font-semibold">Suggested for {jobTitle}</p>
          <p className="mb-2 mt-0.5 text-xs text-muted-foreground">Suggestions only. You can choose any skill below.</p>
          <div className="flex flex-wrap gap-2">
            {roleSuggestions.map((name) => {
              const checked = selected.has(skillKey(name));
              return <label key={name} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1.5 text-xs">
                <input type="checkbox" checked={checked} onChange={(event) => toggle(name, event.target.checked)} />
                {name}
              </label>;
            })}
          </div>
        </div>
      )}

      <div>
        <label htmlFor="skill-search" className="mb-1.5 block text-sm font-medium">Find a skill</label>
        <input
          id="skill-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search all skills"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
      </div>

      <div className="space-y-2">
        {categories.map(([category, names]) => (
          <details key={category} className="rounded-lg border border-border px-3 py-2" open={query ? true : undefined}>
            <summary className="cursor-pointer text-sm font-semibold">{category}<span className="ml-2 text-xs font-normal text-muted-foreground">{names.length}</span></summary>
            <div className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
              {names.map((name) => (
                <label key={name} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/60">
                  <input type="checkbox" checked={selected.has(skillKey(name))} onChange={(event) => toggle(name, event.target.checked)} />
                  <span className="truncate">{name}</span>
                </label>
              ))}
            </div>
          </details>
        ))}
        {categories.length === 0 && <p className="py-2 text-sm text-muted-foreground">No matching skills. Add it below as a custom skill.</p>}
      </div>

      <form onSubmit={addCustom} className="flex gap-2">
        <input
          value={customName}
          onChange={(event) => setCustomName(event.target.value)}
          maxLength={60}
          placeholder="Add a skill not listed"
          aria-label="Custom skill name"
          className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded-md border border-border px-3 text-sm font-medium">Add skill</button>
      </form>
      {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <button type="button" onClick={save} disabled={saving} className="w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">
        {saving ? "Saving..." : "Save skills"}
      </button>
    </section>
  );
}
