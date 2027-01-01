import { lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { Layout } from './components/Layout'
import { LocaleRouter } from './components/LocaleRouter'
import { readable } from './lib/address'
import { FrontPage } from './pages/FrontPage'
import { NotFoundPage } from './pages/NotFoundPage'

// pages load on first visit (the front page ships with the app)
const BooksPage = lazy(() => import('./pages/BooksPage').then((m) => ({ default: m.BooksPage })))
const FindingsPage = lazy(() => import('./pages/FindingsPage').then((m) => ({ default: m.FindingsPage })))
const CitationsPage = lazy(() => import('./pages/CitationsPage').then((m) => ({ default: m.CitationsPage })))
const KetivPage = lazy(() => import('./pages/KetivPage').then((m) => ({ default: m.KetivPage })))
const RootsPage = lazy(() => import('./pages/RootsPage').then((m) => ({ default: m.RootsPage })))
const RootPage = lazy(() => import('./pages/RootPage').then((m) => ({ default: m.RootPage })))
const ReaderPage = lazy(() => import('./pages/ReaderPage').then((m) => ({ default: m.ReaderPage })))
const RefrainsPage = lazy(() => import('./pages/RefrainsPage').then((m) => ({ default: m.RefrainsPage })))
const NotebookPage = lazy(() => import('./pages/NotebookPage').then((m) => ({ default: m.NotebookPage })))
const QueryPage = lazy(() => import('./pages/QueryPage').then((m) => ({ default: m.QueryPage })))
const BinomialsPage = lazy(() => import('./pages/BinomialsPage').then((m) => ({ default: m.BinomialsPage })))
const SumsPage = lazy(() => import('./pages/SumsPage').then((m) => ({ default: m.SumsPage })))
const GlossaryPage = lazy(() => import('./pages/GlossaryPage').then((m) => ({ default: m.GlossaryPage })))
const WeekPage = lazy(() => import('./pages/WeekPage').then((m) => ({ default: m.WeekPage })))
const ToursPage = lazy(() => import('./pages/ToursPage').then((m) => ({ default: m.ToursPage })))
const ReceptionPage = lazy(() => import('./pages/ReceptionPage').then((m) => ({ default: m.ReceptionPage })))
const SourcePage = lazy(() => import('./pages/SourcePage').then((m) => ({ default: m.SourcePage })))
const WitnessesPage = lazy(() => import('./pages/WitnessesPage').then((m) => ({ default: m.WitnessesPage })))
const VocabularyPage = lazy(() => import('./pages/VocabularyPage').then((m) => ({ default: m.VocabularyPage })))
const FrameworksPage = lazy(() => import('./pages/FrameworksPage').then((m) => ({ default: m.FrameworksPage })))
const ChronologyPage = lazy(() => import('./pages/ChronologyPage').then((m) => ({ default: m.ChronologyPage })))
const HaftarotPage = lazy(() => import('./pages/HaftarotPage').then((m) => ({ default: m.HaftarotPage })))
const RetoldPage = lazy(() => import('./pages/RetoldPage').then((m) => ({ default: m.RetoldPage })))
const BracketsPage = lazy(() => import('./pages/BracketsPage').then((m) => ({ default: m.BracketsPage })))
const EtiologiesPage = lazy(() => import('./pages/EtiologiesPage').then((m) => ({ default: m.EtiologiesPage })))
const DivinePage = lazy(() => import('./pages/DivinePage').then((m) => ({ default: m.DivinePage })))
const WorkbenchPage = lazy(() => import('./pages/WorkbenchPage').then((m) => ({ default: m.WorkbenchPage })))
const FormsPage = lazy(() => import('./pages/FormsPage').then((m) => ({ default: m.FormsPage })))
const GematriaPage = lazy(() => import('./pages/GematriaPage').then((m) => ({ default: m.GematriaPage })))
const GematriaLinksPage = lazy(() => import('./pages/GematriaLinksPage').then((m) => ({ default: m.GematriaLinksPage })))
const PlacesPage = lazy(() => import('./pages/PlacesPage').then((m) => ({ default: m.PlacesPage })))
const PlaceListsPage = lazy(() => import('./pages/PlaceListsPage').then((m) => ({ default: m.PlaceListsPage })))
const PlaceArcPage = lazy(() => import('./pages/PlaceArcPage').then((m) => ({ default: m.PlaceArcPage })))
const PlaceLinksPage = lazy(() => import('./pages/PlaceLinksPage').then((m) => ({ default: m.PlaceLinksPage })))
const GenealogyPage = lazy(() => import('./pages/GenealogyPage').then((m) => ({ default: m.GenealogyPage })))
const ElsPage = lazy(() => import('./pages/ElsPage').then((m) => ({ default: m.ElsPage })))
const MasorahPage = lazy(() => import('./pages/MasorahPage').then((m) => ({ default: m.MasorahPage })))
const CiphersPage = lazy(() => import('./pages/CiphersPage').then((m) => ({ default: m.CiphersPage })))
const PsalmsPage = lazy(() => import('./pages/PsalmsPage').then((m) => ({ default: m.PsalmsPage })))
const PentateuchPage = lazy(() => import('./pages/PentateuchPage').then((m) => ({ default: m.PentateuchPage })))
const DivisionsPage = lazy(() => import('./pages/DivisionsPage').then((m) => ({ default: m.DivisionsPage })))
const AcrosticsPage = lazy(() => import('./pages/AcrosticsPage').then((m) => ({ default: m.AcrosticsPage })))
const PagesPage = lazy(() => import('./pages/PagesPage').then((m) => ({ default: m.PagesPage })))
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })))
const BookPage = lazy(() => import('./pages/BookPage').then((m) => ({ default: m.BookPage })))
const ChangesPage = lazy(() => import('./pages/ChangesPage').then((m) => ({ default: m.ChangesPage })))
const ComparePage = lazy(() => import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })))
const ConcordancePage = lazy(() => import('./pages/ConcordancePage').then((m) => ({ default: m.ConcordancePage })))
const LanguagePage = lazy(() => import('./pages/LanguagePage').then((m) => ({ default: m.LanguagePage })))
const ShiftsPage = lazy(() => import('./pages/ShiftsPage').then((m) => ({ default: m.ShiftsPage })))
const DomainsPage = lazy(() => import('./pages/DomainsPage').then((m) => ({ default: m.DomainsPage })))
const DiscoveriesPage = lazy(() => import('./pages/DiscoveriesPage').then((m) => ({ default: m.DiscoveriesPage })))
const BorrowingPage = lazy(() => import('./pages/BorrowingPage').then((m) => ({ default: m.BorrowingPage })))
const SpeechPage = lazy(() => import('./pages/SpeechPage').then((m) => ({ default: m.SpeechPage })))
const LabelsPage = lazy(() => import('./pages/LabelsPage').then((m) => ({ default: m.LabelsPage })))
const EvalPage = lazy(() => import('./pages/EvalPage').then((m) => ({ default: m.EvalPage })))
const NetworkPage = lazy(() => import('./pages/NetworkPage').then((m) => ({ default: m.NetworkPage })))
const LawsPage = lazy(() => import('./pages/LawsPage').then((m) => ({ default: m.LawsPage })))
const SpellingPage = lazy(() => import('./pages/SpellingPage').then((m) => ({ default: m.SpellingPage })))
const TeamimPage = lazy(() => import('./pages/TeamimPage').then((m) => ({ default: m.TeamimPage })))
const CocitedPage = lazy(() => import('./pages/CocitedPage').then((m) => ({ default: m.CocitedPage })))
const PropheticPage = lazy(() => import('./pages/PropheticPage').then((m) => ({ default: m.PropheticPage })))
const MainlinePage = lazy(() => import('./pages/MainlinePage').then((m) => ({ default: m.MainlinePage })))
const NeighbourhoodPage = lazy(() => import('./pages/NeighbourhoodPage').then((m) => ({ default: m.NeighbourhoodPage })))
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })))
const NamesPage = lazy(() => import('./pages/NamesPage').then((m) => ({ default: m.NamesPage })))
const PhrasesPage = lazy(() => import('./pages/PhrasesPage').then((m) => ({ default: m.PhrasesPage })))
const PoetryPage = lazy(() => import('./pages/PoetryPage').then((m) => ({ default: m.PoetryPage })))
const SequencePage = lazy(() => import('./pages/SequencePage').then((m) => ({ default: m.SequencePage })))
const SynopsesPage = lazy(() => import('./pages/SynopsesPage').then((m) => ({ default: m.SynopsesPage })))
const SynopsisPage = lazy(() => import('./pages/SynopsisPage').then((m) => ({ default: m.SynopsisPage })))
const SequencesPage = lazy(() => import('./pages/SequencesPage').then((m) => ({ default: m.SequencesPage })))
const StructurePage = lazy(() => import('./pages/StructurePage').then((m) => ({ default: m.StructurePage })))
const StylometryPage = lazy(() => import('./pages/StylometryPage').then((m) => ({ default: m.StylometryPage })))
const SearchPage = lazy(() => import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })))
const TypeScenesPage = lazy(() => import('./pages/TypeScenesPage').then((m) => ({ default: m.TypeScenesPage })))
const UnitPage = lazy(() => import('./pages/UnitPage').then((m) => ({ default: m.UnitPage })))
const WordplayPage = lazy(() => import('./pages/WordplayPage').then((m) => ({ default: m.WordplayPage })))

/** An older address (`/unit/v:15291`) opened inside the viewer goes on to the readable one, in the
 * same history entry; the server does the same for a page it is asked for. */
function Readable({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation()
  const to = readable(pathname, search)
  return to === undefined ? children : <Navigate replace to={to + hash} />
}

export function App() {
  return (
    <LocaleRouter>
      <Readable>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<FrontPage />} />
            <Route path="browse" element={<BooksPage />} />
            <Route path="browse/:bookId" element={<BookPage />} />
            {/* a passage by its readable address (lib/address.ts), and by its id as it was */}
            <Route path=":book/:chapter" element={<UnitPage />} />
            <Route path=":book/:chapter/:verses" element={<UnitPage />} />
            <Route path="unit/:unitId" element={<UnitPage />} />
            <Route path="compare" element={<ComparePage />} />
            <Route path="discoveries" element={<DiscoveriesPage />} />
            <Route path="labels" element={<LabelsPage />} />
            <Route path="lemma/:lemma" element={<ConcordancePage />} />
            <Route path="phrases" element={<PhrasesPage />} />
            <Route path="sequences" element={<SequencesPage />} />
            <Route path="sequences/:seqId" element={<SequencePage />} />
            <Route path="synopses" element={<SynopsesPage />} />
            <Route path="synopses/:synId" element={<SynopsisPage />} />
            <Route path="changes" element={<ChangesPage />} />
            <Route path="borrowing" element={<BorrowingPage />} />
            <Route path="typescenes" element={<TypeScenesPage />} />
            <Route path="poetry" element={<PoetryPage />} />
            <Route path="wordplay" element={<WordplayPage />} />
            <Route path="names" element={<NamesPage />} />
            <Route path="domains" element={<DomainsPage />} />
            <Route path="domains/:code" element={<DomainsPage />} />
            <Route path="structure" element={<StructurePage />} />
            <Route path="acrostics" element={<AcrosticsPage />} />
            <Route path="divisions" element={<DivisionsPage />} />
            <Route path="ketiv" element={<KetivPage />} />
            <Route path="roots" element={<RootsPage />} />
            <Route path="root/:root" element={<RootPage />} />
            <Route path="read/:unitId" element={<ReaderPage />} />
            <Route path="read/:book/:chapter" element={<ReaderPage />} />
            <Route path="read/:book/:chapter/:verses" element={<ReaderPage />} />
            <Route path="refrains" element={<RefrainsPage />} />
            <Route path="forms" element={<FormsPage />} />
            <Route path="gematria" element={<GematriaPage />} />
            <Route path="gematria-links" element={<GematriaLinksPage />} />
            <Route path="els" element={<ElsPage />} />
            <Route path="ciphers" element={<CiphersPage />} />
            <Route path="masorah" element={<MasorahPage />} />
            <Route path="places" element={<PlacesPage />} />
            <Route path="place-lists" element={<PlaceListsPage />} />
            <Route path="place-arc" element={<PlaceArcPage />} />
            <Route path="place-links" element={<PlaceLinksPage />} />
            <Route path="genealogy" element={<GenealogyPage />} />
            <Route path="query" element={<QueryPage />} />
            <Route path="workbench" element={<WorkbenchPage />} />
            <Route path="divine" element={<DivinePage />} />
            <Route path="etiologies" element={<EtiologiesPage />} />
            <Route path="brackets" element={<BracketsPage />} />
            <Route path="retold" element={<RetoldPage />} />
            <Route path="haftarot" element={<HaftarotPage />} />
            <Route path="chronology" element={<ChronologyPage />} />
            <Route path="frameworks" element={<FrameworksPage />} />
            <Route path="binomials" element={<BinomialsPage />} />
            <Route path="sums" element={<SumsPage />} />
            <Route path="vocabulary" element={<VocabularyPage />} />
            <Route path="reception" element={<ReceptionPage />} />
            <Route path="witnesses" element={<WitnessesPage />} />
            <Route path="source" element={<SourcePage />} />
            <Route path="glossary" element={<GlossaryPage />} />
            <Route path="tours" element={<ToursPage />} />
            <Route path="week" element={<WeekPage />} />
            <Route path="notebook" element={<NotebookPage />} />
            <Route path="psalms" element={<PsalmsPage />} />
            <Route path="prophetic" element={<PropheticPage />} />
            <Route path="laws" element={<LawsPage />} />
            <Route path="cocited" element={<CocitedPage />} />
            <Route path="spelling" element={<SpellingPage />} />
            <Route path="teamim" element={<TeamimPage />} />
            <Route path="pentateuch" element={<PentateuchPage />} />
            <Route path="citations" element={<CitationsPage />} />
            <Route path="findings" element={<FindingsPage />} />
            <Route path="map" element={<MapPage />} />
            <Route path="network" element={<NetworkPage />} />
            <Route path="neighbourhood/:unitId" element={<NeighbourhoodPage />} />
            <Route path="neighbourhood/:book/:chapter" element={<NeighbourhoodPage />} />
            <Route path="neighbourhood/:book/:chapter/:verses" element={<NeighbourhoodPage />} />
            <Route path="mainline" element={<MainlinePage />} />
            <Route path="style" element={<StylometryPage />} />
            <Route path="shifts" element={<ShiftsPage />} />
            <Route path="language" element={<LanguagePage />} />
            <Route path="speech" element={<SpeechPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="eval" element={<EvalPage />} />
            <Route path="about" element={<AboutPage />} />
            <Route path="pages" element={<PagesPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Readable>
    </LocaleRouter>
  )
}
