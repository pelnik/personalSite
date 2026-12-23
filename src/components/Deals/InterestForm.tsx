import React, { useState, type FormEvent } from 'react';
import { errorMessage, type Department, type Interest, type InterestFields, type Priority } from './dealsApi';

const MAX_SEARCHES = 10;

type Props = {
  interest: Interest | null;
  categories: string[];
  sources: string[];
  onSave: (fields: InterestFields) => Promise<void>;
  onCancel: () => void;
};

export default function InterestForm({ interest, categories, sources, onSave, onCancel }: Props) {
  const [chosen, setChosen] = useState(interest?.sources ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const list = (name: string, separator: string) => text(name).split(separator).map((item) => item.trim()).filter(Boolean);
    const number = (name: string) => (text(name) ? Number(text(name)) : null);
    const price = number('maxPrice');

    const searchTerms = list('searchTerms', '\n');
    if (searchTerms.length > MAX_SEARCHES) return setError(`Add up to ${MAX_SEARCHES} searches`);

    // Leaves out a site that has since been removed from the server's list.
    const picked = chosen.filter((source) => sources.includes(source));
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: text('name'),
        category: text('category'),
        searchTerms,
        sources: picked,
        sourceCategories: Object.fromEntries(picked.map((source) => [source, text(`category-${source}`)])),
        maxPriceCents: price === null ? null : price * 100,
        maxDistanceMiles: number('maxDistance'),
        sizes: list('sizes', ','),
        department: (text('department') || null) as Department | null,
        priority: text('priority') as Priority,
      });
    } catch (cause) {
      setError(errorMessage(cause));
      setSaving(false);
    }
  }

  return (
    <form className="interest-form" onSubmit={submit} aria-label={interest ? `Edit ${interest.name}` : 'Add an interest'}>
      <h2>{interest ? `Edit ${interest.name}` : 'Add an interest'}</h2>
      <label>
        Name
        <input name="name" required maxLength={80} autoFocus defaultValue={interest?.name} />
      </label>
      <label>
        Chart category
        <select name="category" required defaultValue={interest?.category ?? ''}>
          <option value="" disabled>Choose one</option>
          {categories.map((category) => <option key={category}>{category}</option>)}
        </select>
      </label>
      <label className="interest-wide">
        Search words
        <textarea name="searchTerms" required rows={4} defaultValue={interest?.searchTerms.join('\n')} />
        <small>One search per line, up to {MAX_SEARCHES}.</small>
      </label>
      <fieldset className="interest-wide">
        <legend>Sites</legend>
        {!sources.length && <p>No sites can be searched yet.</p>}
        {sources.map((source) => (
          <React.Fragment key={source}>
            <label className="interest-site">
              <input type="checkbox" checked={chosen.includes(source)}
                onChange={(event) => setChosen(event.target.checked
                  ? [...chosen, source] : chosen.filter((item) => item !== source))} />
              {source}
            </label>
            {chosen.includes(source) && (
              <label>
                Category on {source} (optional)
                <input name={`category-${source}`} maxLength={100} defaultValue={interest?.sourceCategories[source]} />
              </label>
            )}
          </React.Fragment>
        ))}
      </fieldset>
      <label>
        Highest price in dollars (optional)
        <input name="maxPrice" type="number" min={0} max={10_000_000} inputMode="numeric"
          defaultValue={interest?.maxPriceCents == null ? '' : interest.maxPriceCents / 100} />
      </label>
      <label>
        Farthest distance in miles (optional)
        <input name="maxDistance" type="number" min={0} max={25_000} inputMode="numeric"
          defaultValue={interest?.maxDistanceMiles ?? ''} />
      </label>
      <label>
        Sizes (optional)
        <input name="sizes" defaultValue={interest?.sizes.join(', ')} />
        <small>Separated by commas, such as “M, L”.</small>
      </label>
      <label>
        Department
        <select name="department" defaultValue={interest?.department ?? ''}>
          <option value="">Any</option>
          <option value="mens">Men&apos;s</option>
          <option value="womens">Women&apos;s</option>
          <option value="kids">Kids&apos;</option>
        </select>
      </label>
      <label>
        Priority
        <select name="priority" defaultValue={interest?.priority ?? 'normal'}>
          <option value="high">High</option>
          <option value="normal">Normal</option>
          <option value="paused">Paused</option>
        </select>
      </label>
      {error && <p role="alert" className="deal-error interest-wide">{error}</p>}
      <div className="deal-buttons interest-wide">
        <button type="submit" disabled={saving}>Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
