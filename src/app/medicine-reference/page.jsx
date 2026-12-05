import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, Search } from 'lucide-react';
import MedicineImage from '@/components/MedicineImage';
import { readMedicineReference, referencePageSize } from '@/lib/medicineReference';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Medicine Reference | VitalCare' };

const sourceLinks = {
  IN: {
    title: 'India essential medicines',
    href: 'https://cdsco.gov.in/opencms/opencms/en/consumer/Essential-Medicines/'
  },
  US: {
    title: 'U.S. FDA product listings',
    href: 'https://www.fda.gov/drugs/drug-approvals-and-databases/national-drug-code-directory'
  }
};
const formatNumber = number => new Intl.NumberFormat('en-IN').format(number);

function pageLink(filters, page) {
  const params = new URLSearchParams();
  if (filters.search) params.set('q', filters.search);
  if (filters.market) params.set('market', filters.market);
  if (filters.photos) params.set('photos', '1');
  if (page > 1) params.set('page', String(page));
  return '/medicine-reference' + (params.size ? '?' + params.toString() : '');
}

function sourceLink(record) {
  if (record.market === 'IN') return sourceLinks.IN.href;
  if (record.set_id) return `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(record.set_id)}`;
  return `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${encodeURIComponent(record.code)}`;
}

function ReferenceCard({ record }) {
  return (
    <article className="card-surface flex min-w-0 flex-col overflow-hidden">
      {record.image_path && (
        <a href={record.image_path} target="_blank" rel="noreferrer" aria-label={`View full package image for ${record.name}`}
          className="block h-44 bg-neutral-100 p-2 focus-visible:outline focus-visible:outline-2">
          <MedicineImage src={record.image_path} alt={`Package label for ${record.name}, package NDC ${record.package_code}`} fit="contain" />
        </a>
      )}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <p className="text-xs font-semibold text-neutral-600">{record.market === 'IN' ? 'India · NLEM 2022' : record.kind}</p>
          <h2 className="mt-1 break-words text-base font-bold">{record.name}</h2>
          {record.generic_name && record.generic_name.toLowerCase() !== record.name.toLowerCase() && (
            <p className="break-words text-sm text-neutral-600">{record.generic_name}</p>
          )}
        </div>
        {record.market === 'US' && (
          <div className="break-words text-xs leading-relaxed text-neutral-700">
            <p>{[record.form, record.strength].filter(Boolean).join(' · ')}</p>
            <p>{record.labeler}</p>
            <p>Product NDC {record.code}</p>
          </div>
        )}
        {record.image_path ? (
          <p className="border-t border-neutral-200 pt-2 text-xs text-neutral-700">
            DailyMed package label · NDC {record.package_code}
          </p>
        ) : (
          <p className="text-xs text-neutral-600">
            {record.market === 'IN' ? 'Generic listing. Packaging varies by brand.' : 'Package image unavailable.'}
          </p>
        )}
        <a href={sourceLink(record)} target="_blank" rel="noreferrer" className="mt-auto inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4">
          {record.market === 'IN' ? 'View NLEM source' : record.set_id ? 'View DailyMed label' : 'Look up label on DailyMed'}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

export default function MedicineReferencePage({ searchParams = {} }) {
  const search = typeof searchParams.q === 'string' ? searchParams.q.trim().slice(0, 100) : '';
  const market = ['IN', 'US'].includes(searchParams.market) ? searchParams.market : '';
  const photos = searchParams.photos === '1';
  const page = Math.max(1, Math.min(10000, Number.parseInt(searchParams.page, 10) || 1));
  const filters = { search, market, photos, page };
  const catalog = readMedicineReference(filters);

  return (
    <div className="space-y-6">
      <Link href="/store" className="inline-flex items-center gap-2 text-sm font-semibold hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Medicine Store
      </Link>
      <header className="rounded-3xl bg-neutral-950 p-6 text-white sm:p-9">
        <BookOpen className="mb-4 h-6 w-6" aria-hidden="true" />
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Medicine Reference</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-200">
          Search India’s essential medicines and U.S. product listings. Package images are tied to specific package codes. Check prices and availability in the Medicine Store.
        </p>
      </header>
      {catalog ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {catalog.sources.map(source => (
              <div className="card-surface p-4" key={source.market}>
                <p className="text-2xl font-extrabold">{formatNumber(source.entries)}</p>
                <a href={sourceLinks[source.market].href} target="_blank" rel="noreferrer" className="text-sm font-semibold underline underline-offset-4">
                  {sourceLinks[source.market].title}
                </a>
                <p className="mt-1 text-xs text-neutral-600">
                  {source.market === 'US'
                    ? `Snapshot ${source.snapshot_date} · ${formatNumber(source.images)} matched package images`
                    : 'National List of Essential Medicines 2022'}
                </p>
              </div>
            ))}
          </div>
          <form action="/medicine-reference" method="get" className="card-surface grid gap-3 p-4 lg:grid-cols-[minmax(12rem,1fr)_auto_auto_auto] lg:items-end">
            <label className="grid gap-1 text-sm font-semibold">
              Search medicines
              <input name="q" defaultValue={search} maxLength={100} placeholder="Brand, generic name, or product NDC"
                className="min-h-11 rounded-xl border border-neutral-300 px-3 text-sm font-normal" />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Market
              <select name="market" defaultValue={market} className="min-h-11 rounded-xl border border-neutral-300 bg-white px-3 text-sm font-normal">
                <option value="">All sources</option>
                <option value="IN">India</option>
                <option value="US">United States</option>
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input name="photos" type="checkbox" value="1" defaultChecked={photos} className="h-4 w-4 accent-black" />
              With package image
            </label>
            <button type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-black px-4 text-sm font-semibold text-white hover:bg-neutral-800">
              <Search className="h-4 w-4" aria-hidden="true" /> Search
            </button>
          </form>
          <p className="text-sm text-neutral-700">
            {catalog.total ? `${formatNumber((catalog.currentPage - 1) * referencePageSize + 1)}–${formatNumber(Math.min(catalog.currentPage * referencePageSize, catalog.total))} of ${formatNumber(catalog.total)} results` : 'No matching medicines'}
          </p>
          {catalog.records.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.records.map(record => <ReferenceCard key={record.code} record={record} />)}
            </div>
          )}
          {catalog.pages > 1 && (
            <nav aria-label="Medicine reference pages" className="flex flex-wrap items-center justify-between gap-3 text-sm">
              {catalog.currentPage > 1
                ? <Link href={pageLink(filters, catalog.currentPage - 1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border bg-white px-4 font-semibold"><ArrowLeft className="h-4 w-4" /> Previous</Link>
                : <span />}
              <span>Page {formatNumber(catalog.currentPage)} of {formatNumber(catalog.pages)}</span>
              {catalog.currentPage < catalog.pages &&
                <Link href={pageLink(filters, catalog.currentPage + 1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border bg-white px-4 font-semibold">Next <ArrowRight className="h-4 w-4" /></Link>}
            </nav>
          )}
        </>
      ) : <p role="status" className="card-surface p-4">The medicine reference snapshot is unavailable.</p>}
    </div>
  );
}
