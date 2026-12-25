## Unreleased

- Data: PTM_Pipeline v1.8.0. The sites and the statistics are those of v1.7.0.
- Mutations: ClinVar conditions are assigned to disease families by the release's rules for ClinVar names, with a new family, Epilepsy and seizures. `tests/test_clinvar_families.py` compares the families with the release's own column.
- DepMap cell lines at each site, in all four explorers: a filter by cell line, a column on the Sites page, a row in the site card's Mutations block (methylarginine lists them under Changes) and a column in the Sites download. Each name links to its DepMap page. Methyllysine, lysine and phosphorylation also have the filter "Changed in DepMap cell lines", as methylarginine does.
- AlphaMissense at each site: the mean score of the 19 substitutions as a column on the Sites page and in the download, and a filter in three ranges (below 0.34, 0.34 to 0.564, 0.564 or more). No statistic uses it.
- Sites download: `functional_band` (phosphorylation) gives the range in place of a code. Cell lines are separated by `|`, as one name holds a semicolon.
- Site files: `marks.annotations` joins a table of one row per site (CONTRACTS.md).

## 0.7.0 (2026-12-23)

> Downloads: one row per record, with the gene, UniProt accession, position, source and paper.
> One site card in all four explorers, and RNA and DNA evidence at each site, each with a figure and a table.
> Structure and Conservation are separate headings. Back closes the last section opened.
> A group of proteins: a table by protein on Interactions and Mutations.
> Some download files have new names and column names; the changelog lists them.

- Changed for scripts that read the downloads:
  - New column names, one row per record: "Proteins at the sites", "Protein partners (STRING)", "Experimental structures (PDB)", "Predicted complexes", cell maps, and the inhibitor, knockout and knockdown table.
  - The other files of one protein (sites, map, regions, mutations, cell locations) start with two new columns, `gene` and `uniprot_accession`, and some also have `uniprot_position` after the site. The column names they had are the same.
  - Gene list test: `background` (the size) is now `background_size`; `background` names the background.
  - Protein partner classes on the Interactions page: one row per protein (`gene`, `accession`) in place of a `genes` list; the count column ends in `_with_the_label` (`methylated_proteins` is now `methylated_proteins_with_the_label`; the same on the other explorers).
  - Structures with RNA or DNA: `protein` is now `accession`.
  - Interactions page: files are named by their table's title in place of `ix-na_1`, `ixs-cells_3` and so on.
  - All tests (Methods): the column `q ▴` is now `q`.
  - The Sites, Proteins and Statistics tables have the columns they had.
- A selection of several proteins (a disease, a pathway, a gene list), the same in all four explorers:
  - Interactions and Mutations start with a table by protein: the number of its selected sites with each kind of evidence, with a figure and a table to download.
  - Interactions: a section whose tests could not be run on the selection, or with no records for it, is named in one line in place of an empty card. Tests that were not run are no longer shown as "n.s.".
  - Interactions: protein complexes and Gene Ontology terms are the ones with most of the selected proteins.
  - Interactions: the share of partners with a site is given beside the share of all human proteins in every explorer.
  - Network: up to 30 proteins are all named, with more space between them; one line of counts, with the proteins that have no link; Download is beside the other buttons.
  - Overview: a card with no significant row says so ("No row reaches q ≤ 0.05") in place of "None ≥ 1.1×".
  - The RNA-bound peptide or region column of methylarginine counts RBDmap and pCLAP too, and a protein whose sites were not measured has a dash in the figure, as on the page.
  - Mutations: Download is at the right of each heading, and the boxes that take a site show an example from the explorer.
  - Search: a pathway, term or disease typed in full and entered selects it ("Metabolism of RNA"); "of", "and", "in" and similar words are no longer read as other names of genes.
  - An empty result says the same on every tab, with the filters and words that can be removed.
  - A gene named by more than one protein (H3, H2A) has its accession beside it.
  - Phone: Filters, the count and Clear all stay in view.
- Sites table, phosphorylation, methyllysine and lysine: the RNA/DNA column has short names, and the sequence column shows sequence motifs only; the other evidence is in the filters and on the site card.
- Header: the PTM menu is in the full header of every page, not only the Overview's and the small header.
- The share of human proteins with a site, the counts and release links in Methods, and the mutation sources' names are computed or read from the site file, not written in the code.
- Citations: the phosphorylation, methyllysine and lysine explorers now also cite ProtVar and the AlphaFold-Multimer models behind their predicted interfaces.
- Downloads: every TSV names its protein by gene and UniProt accession and gives the UniProt position of a site; numbers use a plain minus sign; links in a table (papers, PDB, ClinVar) have a column of their own. Partners outside the dataset have their full protein name (read from `data/names.json` when a table is downloaded), and an evidence grid of a longer selection says how many of its sites it lists.
- Downloads: "Proteins at the sites" is one row per site and record, with the partner's name, accession, species and class, the method, the source and its ID, and the paper. Protein partners, complexes, predicted complexes, PDB entries, interfaces, other modifications, protein classes, disease associations, cell maps and inhibitor and knockout tables also hold every row with its identifiers and numbers.
- Downloads: the files of the Interactions page are named by their table's title, and "Show all rows" saves all rows.
- Mutations on a protein page: a source with no change at the residues counted has no empty chart with a Download that gives nothing.
- Downloads: each group of "Proteins that write or bind" and similar tables saves its own rows; "Sites with no change" says which sites it lists; the Conservation file has the gene and accession; PubMed IDs are in one column, not two.
- Statistics, what the pages show (no value of the release's statistics table changed):
  - A test within each protein leads with its odds ratio and 95% interval, in place of the fold of the pooled counts, which can point the other way; the fold is given beside it. The reading (more often, less often) follows the odds ratio. The landing and Compare pages read the rows the same way; in the Compare download `measure` is now `measure_shown`, and `fold` is always the fold.
  - A selection or gene list: a protein set, term or compartment holding fewer than 3 of its proteins shows its counts and is not tested. It stays in the count of tests, so no other q gets smaller (`website.compare.min_shared`).
  - Localization with a selection, average view: the test is the one the page names, within abundance deciles, in place of the p that was not adjusted for abundance; a selection made with the map, or naming its proteins, is not tested.
- Statistics, descriptions only (no value changed): the q values of a selection compared with the other sites are over the tests of all questions together, not within each question; the cell map of a selection names its one-sided hypergeometric test; the background of the protein-set tests is all reviewed human proteins, not the others; the Mutations summary gives the odds ratio beside the fold; "not significant" in place of "no difference"; a q just under 0.05 reads "< 0.05".
- Citations: the Gene Ontology papers are in every explorer's citation file, and the by-protein interaction figure cites the pepR-MS compendium.
- Localization: the color key takes two lines.
- Wording: plain headings for bound RNAs, evidence overlap, adjusted factors and clustering.
- Localization: the pictures of the cell and nucleus come first, before the table of regions.
- Localization: the statistics of the introduction moved to Methods; the color key stays.
- RNA and DNA contact: the table and figure also show PDB contacts of residues within 5 aa of the site, each with its residue and entry.
- Localization of one protein: compartment names no longer run past the edge of the map.
- Interactions: the grid of proteins with shared partners has a key on the page: what each number counts and what the outline means.
- Each section opened is a step of the history: Back closes it, without drawing the page again; closing it by hand takes the step away.
- Protein page: the sequence names its UniProt entry, with a link.
- Addresses: open sections are written short (`open=p-struct.cons`) and sites by accession and residue (`Q13148-275.partners`) instead of a place in the release's list; links copied earlier still work. Closing a heading takes its sections out of the address, a section the page opens itself is not added, and opening one keeps the selected site. Back and Forward put the sections back as well as the page, and a search with the page it opens is one step. The `/` key reaches the search box when the toolbar has slid away. The interaction evidence figure draws domain names over overlapping domains.
- Protein page: Structure and Conservation are two headings (links to the old one open Structure), and a heading with one section opens it. On a phone, column names and cells of every stacked table wrap, "Scroll sideways" shows once and only where a table scrolls, a section with a small picture starts at the same edge as the others, and Download is as tall as the buttons beside it. Figures: names of neighboring sites in the RNA and DNA figure, and the axis labels of the tile figures, no longer overlap.
- Search: a gene symbol that reads as another gene and a site ("DPP6" as DP P6) is no longer taken as that site.
- One site card in one order in all four explorers (`website.protein.card.blocks`): the header, the summary rows (writer, eraser, proteins in a structure, RNA, DNA, variants, conservation, other modifications nearby; a row with nothing recorded is left out of the page and kept in the table as "none recorded"), then the folds Interactions, RNA and DNA contact, Mutations, experiments, Position in the protein, Sources, Other attributes. A fold with something in it starts open (`card.open`); one with nothing is closed and says "none recorded" on its line; Other attributes starts closed. The card's Download gives one figure (PNG, SVG, PDF; `kit-sitefig.js`, credits from `figure_cites.site_card`) and one table (gene, site, accession, fact, value, count, source, id, link, data_version) from the same rows, `K.card.siteFacts`. A unit stays with its number in the Method column, the species cell lines up with its heading, and a folded list of UniProt papers has no closing bracket on its own line.
- Downloads: the evidence matrix figure prints whole column names with a color key; "Proteins at interfaces" has a Download menu; the Proteins table figure waits for the marks; the evidence grid of a filtered protein names the filter, and a selection's grid rows name the selection; a table export with no panel falls back to the page's tables; a tile figure names its rows as the tile does; table cells (clustering architecture, Open Targets) keep their words apart; Interactions tables say how many rows the figure draws of the whole table; the Interactions records table maps PDB chemical components (KCR, PRK, ...) as the site card does; the unused `.evpop` styles are removed.
- Selections: more than 2 selected sites are one row each on Mutations and Interactions (the site's name, then its facts; the card opens from the row, and `open=` links still open the right section), grouped under their protein, with "Show all" on both tabs and every protein of a list listed; the Sites tab no longer repeats the mutation cards. A comparison with the other sites of a selection below the test minimum is one line. The toolbar says "Not tested." for such a selection; the condensate tile counts the section's list; the records link in a site's summary appears only where the site has a record; the mutation tables' Tested line counts the sites with a change in the cohort shown; the densest-clusters count follows the rows shown and its filtering chips are labeled Show; "Same genes in <explorer>" carries the genes when the search has a term; a selection of no site shows only "No sites match" on every tab; interaction tiles read … until the tests are in; the density button reads "Rows: comfortable / compact"; the Interactions page is titled Interactions; on a phone, stacked-table labels no longer overlap the next cell, and a selection is one line with the tabs in one scrolling row.
- Partners at a site name the mark they are about: the records of a residue's modified state are listed by the state the structure models (`website.protein.card.records.state_groups`, `own_states`, `components`), the explorer's own marks first and the summary line counting only those; other modifications sit under their own heading (Kac, Kcr and so on). The table and download have State and Species columns, human proteins first, a chain of the entry that holds more than one protein is marked "fusion chain", and the line reads "In a structure with Kme1, Kme2 or Kme3" in place of "Binds the modified residue". A variant residue is no longer listed as the unmodified residue; "Structures" on the card and the map's PDB entry count say what each counts; a distance reads "distance 2.8 Å"; "PPP2CAANDPPP2R1A" in UniProt's text is given its spaces; UniProt's disease variants lead the Variants line; lysine and methyllysine card headers name every modification recorded at the residue.
- Charts and lists: each chart's key draws its marks one entry at a time (only the marks drawn) with axis titles; credits follow `website.figure_cites`, a list of DOIs per figure; the protein classes, disease associations, clustering and other-modification sections and the PDB list have a Download menu with every row; the DepMap tile downloads on the first click.
- Figures: the credit strip lists the references a table's rows name, or the site's whole list in small type, without `open=` in the address; protein-page figure titles name the protein and the nearest heading; the DepMap tile, the change and gene-effect charts get a Download menu; PDF added to the conservation, sequence logo, STRING partners and interaction evidence figures; tile figures keep their values clear of the points and label the whole axis.
- Table downloads: cells keep their parts apart and their full text, columns of buttons and links are left out, the TSV and the figure of a table with more rows than the page shows (STRING partners, ClinVar, gnomAD, complexes, changes) hold or count every row, STRING's Methylarginines column holds the count, `data_version` in TSVs is the data release, and the changes table follows the Without/With hypermutated switch.
- RNA and DNA evidence at a site, one model in all four explorers (`kit-nucev.js`, lanes from `website.protein.card.evidence.levels`): the best level per site and nucleic acid (at this residue, one of several candidate residues, in a peptide, in or beside a bound fragment, none recorded), a figure (PDF, SVG, PNG) and a table and TSV that carry the same rows, in the Interactions site card, the selected-site card and the protein page's RNA and DNA section. A crosslink read from one spectrum's several possible residues is a candidate, not a crosslink at the site: the web build derives it from the `rna_crosslinks_single` role (`placed:` on a `residue_evidence` table, column `place`); no statistic changes. Labels: RBR-ID is a peptide; CAPRI ADJ, RBDmap and pCLAP are next to a crosslink or in a fragment, not "bound peptide"; Kramer 2014 is not "in living cells"; the structure tile says PDB structures within 4 Å. Old filter keys and links still resolve.
- One click on a modification site opens that site's card: each map head takes the area nearest to it (heads under 7 px apart open the chooser), a point of the mutations chart opens its card, the 3D viewer's card link, the selection pill, the Sites table's evidence chip (no popup) and the variants chip land on the card's header, the network keeps the one selected site, and Enter on a map site moves focus to the card heading.
- The site card as a PNG leaves out closed folds and the header buttons. The protein map's rows are the same on every visit.
- Search no longer drops part of what was typed: two or more named sites (AKT1 S473 T308, AKT1 S473 vs AKT1 T308) open the Sites view with exactly those sites; pS15, Rme275 and Kac120 keep their site and pick the explorer; residues written out (arginine 275 of TDP-43, Arg275, phosphoserine 15) are read, and link words (of, in, at, and, vs) are ignored only in a phrase with a site.
- The protein map's Download menu offers the map only; the evidence grid stays in the sites menu.
- The Undo toast no longer takes clicks meant for the page under it; only its Undo button does.
- Interactions and the selection pages, each thing said once: a selection too small to test leaves out the tiles of tests (the "Too few to compare" line stays); tile tags say what the tile does ("Experimental structures" without "not tested", and the two RNA tiles in living cells are "RNA-bound" and "RNA-crosslinked"); a tile that quotes the same tests as an earlier one, or the same numbers as the row above, is left out; the headline tile no longer gives an "n of m tests differ" that disagrees with the section tile; a site card's "Around the site" summary and the "Whole protein" line are not repeated; the selection line names only the matched words; counts of 1 are singular; the pinned sidebar no longer repeats the selection bar.
- Protein map figure: each source is listed once, and the RBR-ID key reads "RNA-contact residues (RBR-ID)".
- Selected sites (one or two): a Download in each site's header gives PDF, SVG or PNG of the protein map zoomed to the site and 30 residues each side, with the protein page's rows.
- Undo, in the toast at the foot of the window, follows every change to the selection: removing a filter chip, changing or clearing filters in the sidebar, removing a search term, and deleting a saved selection. Undo goes back one step in the browser history when the previous entry is the state being restored, and restores the whole address (search, filters, page, options, open sections) otherwise. Clear all keeps the current page (the gene list page returns to the Overview). The Saved menu stays in the bar after Clear all. Copy link is one button in the bar. Open sections that a page no longer has leave the address. A link with a filter or value this site does not have drops it from the address and says so.
- Protein map figure: the key lists only what is drawn in the window (Disorder only where its wave shows, Aromatic only for the residues present); "Data sources" in its credit lists the references of the rows and marks it draws (declared per row in the site file, `website.protein.map.cites`, and by the sources a mark names), with the site's own datasets, and all of them when a drawn row declares none; a site's download widens from 30 residues each side to a domain or region that holds the site, up to 120 residues; the Charge and Hydropathy axis labels no longer touch.
- Selected sites (Interactions and Mutations tabs): a Download menu in the section head gives an evidence grid of the listed sites (one row per site, one column per count or yes/no fact, shaded per column) as PDF, SVG and PNG, and as a TSV with the protein accession, the position and, per count, its source. The protein page's sites menu has the same grid for all of the protein's sites. Nothing is added to the page itself.
- Protein page, on the four human explorers: "Disease associations", "Other modifications" and "Sequence" moved into one closed group at the end, "Miscellaneous". Their anchors and `?open=` links still open them, and open the group.
- Names in a list: a name that is the current gene symbol of a reviewed human protein is that protein's, never another protein's old or alternative name (USP10 is no longer read as USP32). One with no mark in the explorer is listed under "Left out of the list", and gets no "Did you mean" suggestion (ROCK1). The symbols come from the snapshot's FASTA headers, `absent_genes` in the page data.
- Choosing a suggested filter drops the words left in the search box that name no protein, and says so under the box ("Left out of the search"), in place of an empty selection.
- Pasting a list of two or more names opens "Your gene list" whether you press Enter or wait.
- The selection bar shows Save and Test this list as buttons, beside Copy link.
- The Sites download menu starts with "Site table (TSV)", then the size and the figure formats, named "Sites (PDF)", "Sites (SVG)", "Sites (PNG)".
- The counts in the header keep the current selection when clicked.
- Your gene list tests against "All reviewed human proteins" by default, or "Proteins with a <mark>", the explorer's own word for its marks (the earlier background, each source its own). One choice for the page, kept in the address (`bg=marked`), with the background and its count under the table and a `background` column in the TSV (the earlier `background` column, the background's size, is now `background_size`). Sets whose source does not count the reviewed proteome are tested under the second background only; the background line gives the number of sets tested ("20,416 reviewed human proteins (UniProt); N of M sets"). No release statistic changes.

## 0.6.0 (2026-12-08)

> A Mutations page: ranked sites, tumors, inherited disease, and a chart of all sites.
> Paste a list of genes, accessions or sites to test it.
> A small selection gets an "about these sites" block on every tab; Compare marks sets the explorers side by side.
> Link previews and UniProt numbering for proteins that papers number differently.
> Two labeled versions everywhere: App: PTMcontext 0.6.0 and Data: PTM_Pipeline v1.7.0.

- Network view: names and lines keep their size under zoom. Zoom in, Zoom out and Fit are on the figure. Drag a protein to move it; the move is kept in the address (`move=`) and in exports. A protein found with Find genes can be added to the drawing (`add=`). Hide name / Show name and Name size. "Open in STRING ↗" opens the drawn proteins on STRING. The Find genes note says when the selection limits the drawing, and Proteins: top is hidden then. A selected, pinned or found protein's name sits beside its node.
- Network link on a phone: the address's `zoom=` ends with the layout it was made in (`d` desktop, `p` phone). A link opened on the other layout, and an older link without it whose selected or pinned proteins fall outside the window, keeps the zoom and centers on those proteins. A link opened on the same layout is unchanged.
- Published findings on its methylation (the card that was "Experiments on its methylation") on the protein page, after the Sites table: the header cells sit over their columns, and the table is kept in PDF exports.
- Interaction evidence by site on the protein page: dots colored by RNA, DNA, protein, or RNA and DNA, as in the Network, with a domain and disorder track, site names, hover and click. Domain names are written inside the boxes where they fit, in the figure and in its export.
- Gene to protein: the Network cluster table reads "Top proteins" in place of "Top genes". The list summary and the selection note say protein where proteins are counted or ranked.
- Protein interactions fold on the protein page, the same on the methylarginine, phospho, methyllysine and lysine explorers: the proteins at the sites, "Protein partners (STRING)" (the table and the small STRING graph, one name everywhere, also in exports and the header button), the interfaces, and "Network" (the protein in its cluster, with "See in network"). The lysine Interactions page has a "Protein partners (STRING)" section, and the site cards of the four explorers carry the "Protein partners" tag.
- Methods: sections of questions that belong to another tab are grouped under the tab's name.
- Filters: the Methylation state group follows the interaction groups, in the Overview's order.
- One order on every page: Localization, Disease, Classes and pathways, Enzymes and readers, Other modifications, Position in the protein, More questions, Studies and databases. The Overview, sidebar, filter rail, protein page, site card, Compare and Methods follow it. Old links keep working.
- Disease associations (Disease Ontology): the Overview tile leads with the 8 terms of the largest fold (q at most 0.05, fold at least 1.1, 15 to 500 genes, ties by q, no term beside its own ancestor or descendant), each with q, n and its organ-system class (left out when the term's name has it); the question page's first list follows the same rule and order; the 15 classes are its second view. Compare and the protein page group diseases by the 15 organ-system classes of the Disease Ontology's curated Alliance of Genome Resources subset (DO_AGR_slim), from the existing disease_ontology rows (no new statistics). The DisGeNET family tiles leave the Overview; the protein page keeps them under "DisGeNET terms and families".
- "Disease variants" is now "Mutations" (the address `#mutations` is unchanged). The protein page has "Cancer cell dependency (DepMap)" and "Mutations in tumors and cell lines" as two cards; `?open=p-depmap` opens the second.
- Source names: "gnomAD (population variants)", "TCGA tumors", "DepMap cell lines", "ClinVar (clinical variants)". Disorder rows read "Disordered" and "Ordered". Shorter labels, legends and hover text throughout.
- Show in 3D opens the experimental entry listed on the site card directly, and names no entry before it is loaded. Phone top bar and selection controls fit at 320–430 px.
- The Mutations page's first view reads one summary file instead of the selection's table shards (lysine build: 5.3 s to 1.7 s).
- Consistency audit: `tools/audit/consistency.js` opens fixed sites (`tools/audit/consistency_probes.json`) in the site card, protein page, Interactions, Sites, Proteins and Network views and in the Sites and Proteins downloads, and fails when a count or name differs between them. CI job `consistency (<site>)`, on for methylarginine and phospho (`website.ci.audit.consistency`). The Sites download now gives the same writers and partners as the site card.
- Phone scroll audit: `tools/audit/phone_scroll.js` opens every tab, Interactions section, site card, protein page and Overview question page of a built site at 360, 390 and 430 px with every fold and "Show all" button open, and fails when a page is wider than the screen, naming the element. CI job `phone-scroll (<site>)`, on for methylarginine, methyllysine, phospho and lysine (`website.ci.audit.phone_scroll`).
- Versioning: the app version is one number for the whole website (`pyproject.toml`, `ptmcontext/__init__.py`, `CITATION.cff` and every site's citation file). Pages and downloads read "App: PTMcontext 0.6.0" and "Data: PTM_Pipeline v1.7.0 (doi:...)". `VERSIONING.md` has the rules (MAJOR, MINOR, PATCH), the release checklist and the 1.0.0 deploy plan. Help has a "What changed in the site" section, made from the headings of this file when the explorer is built. `.zenodo.json` gives Zenodo the software's metadata. `tests/test_release_version_consistency.py` fails when the versions, this file and the documents disagree.
- Compare marks: a page beside the landing page (`compare/index.html`, data in `compare/compare.json`) that puts each explorer's own published result for the shared questions side by side (disorder and structure, sequence motifs, condensates, cell compartments, RNA and DNA binding, PANTHER classes, disease families). Pick the explorers and a question group, sort by an explorer's fold, download a table or a figure. Nothing is recomputed or pooled. The pairs come from the landing config's `compare` block; each explorer's header and switcher menu link to the page.
- Usability fixes from four walkthroughs of the live explorers:
  - While a selection's data load, counts and the "too few to test" verdict give way to "Loading 138,022 phosphosites…" (the rail, the bar, the tab counts, the Overview and Proteins pages).
  - Site rows say "3 changes (k) · O/E 22 · q 0.03"; one change reads "1 change" with its O/E muted. The protein page's table of sites shows the UniProt position beside a site the page numbers differently, and has readable column names in its TSV (`tcga_tumors_changed`, `tcga_oe`, `clinvar_pathogenic_n`, `hotspot_note`, `disordered` ...) and an AlphaMissense column once AlphaFold DB answers.
  - A pasted list on Mutations opens with one sentence ("0 of 81 tested sites changed more than expected in TCGA (q < 0.05)") and says why sites were not tested, from the release's rules. Site names carry the UniProt position where the page numbers a protein as papers do (VCP R154 (UniProt R155)), and ClinVar's protein change is shown as ClinVar writes it (R155H). The ranked-site, pasted-list and inherited-disease TSVs gain `uniprot_position`, `disordered` and `disorder_class`, and readable names.
  - Search: "GENE R3" is a site before any fuzzy name, also while the marks load, and its suggestion shows the UniProt position.
  - Selection bar: a visible Copy link that says "Link copied", and "Same genes in <other explorer>" in its menu (from `sites.json`). The page behind "Make figures" is now "Sequence logo" and follows the selection. The Sites download names its table "Site table (TSV)"; the logo export is `..._sequence_logo_counts`.
  - `website.license` (the Download section), and `license` in the landing config.
  - The gene list page names its comparison ("Compared with: the 4,439 methylated proteins"); the Overview's key findings say when the lower-confidence switch is on; the landing page's `og:image:alt` no longer repeats the title.
- A selection of a few sites or proteins now leads with an "about these sites" block on each tab that shows it: the question pages (the classes or sets each selected site or protein falls in, then the whole dataset under "All marks, not your selection"), Sites, the disordered regions page, Mutations and a single Interactions section. A question page says "tested in your browser" only when the selection is large enough to test, and an untested cell says why.
- Open sections in the address: a copied link reopens the sections that are open (`open=` in the hash, the ids of folds that differ from their default, a leading `-` for one closed that starts open). It covers the folds on every page, including the small-selection blocks and the protein page's groups, is kept for the page shown, and ignores ids a page does not have. Old links work as before. Code: `kit-openlink.js`.
- Table of sites on the protein page: each source is one column (k and O/E on one line, q under them, the ring on the cell) with a small menu to sort by k, O/E or q. The TSV keeps separate columns.
- Inherited disease grid: "Other / unassigned" follows "All", and the rotated family names show in full.
- Mutations page: "Paste a list" in "Test the sites you chose" takes gene symbols, UniProt accessions and sites (up to 5,000 sites, kept in the address as `ml=`), says how many genes and sites it read and which names it did not find, and reports for TCGA, DepMap and gnomAD (ClinVar descriptive) the release's site-set test over the list (k against the summed expected count; p from the exact tail of the sum of binomials the release samples), then each site with a Benjamini-Hochberg q across the list. TSV download. Help describes it.
- Ranked sites: each table shows the top 20 by p whether or not q is below 0.05, counts the sites with q < 0.05 in its header, and shows rows with q at or above 0.05 lighter, with their q. The empty-state text appears only for a source with no tested site.
- Mutation propensity (PTM_Pipeline v1.7.0). For every known site and every other candidate residue with a change, the release gives the changes seen in TCGA tumors, DepMap cell lines, ClinVar and gnomAD against the changes the residue's codon predicts: O/E, a binomial p and a Benjamini-Hochberg q. The release's [data dictionary](https://github.com/Shechterlab/PTM_Pipeline/blob/v1.7.0/releases/v1.7.0/data_dictionary.tsv) defines every column. TCGA and DepMap use their own mutation spectra. ClinVar and gnomAD use gnomAD's germline rates (mutation_rate_methylation_bins; [Karczewski et al., Nature 581:434 (2020)](https://doi.org/10.1038/s41586-020-2308-7)). ClinVar is descriptive, because its variants reflect clinical testing more than mutation.
- New `website.propensity` block in the four site files. `ptmcontext/web/propensity.py` writes `data/m` (per protein, read when a card opens, like `data/g`), `data/wf.json`, `data/gn.json` and `data/onco.json`.
- Lollipops on the Cancer cell lines and tumors card and the Germline variants card, one per source. Stick height is the count the card shows, circle size is O/E, and a ring marks q below 0.05. The tooltip gives O/E, expected and q, and for gnomAD the lower tail. ClinVar has no ring. The old "at least 3 times the protein's average" flag, its "Flagged only" chip and `flag_ratio` are removed.
- Site card: a "Mutation propensity" line with the site's O/E, raw p and q in each source (gnomAD adds the lower tail when O/E is below 1), and an "Add to tested sites" button. The Germline lollipop marks q below 0.05 for fewer variants than expected with a dashed ring.
- Mutations page (`#mutations`, first called Mutation frequency), for the current selection or the whole list. Views: Ranked sites (the default: the sites with q below 0.05 in tumors, cell lines and, for fewer than expected, gnomAD, top 20 each, with a TSV), Cancer: tumors, Inherited disease (ClinVar pathogenic and likely pathogenic variants by disease family, `mv=clinvar`; the families come from the release's `scripts/disease_families.py`, read as text at build time, with `website.propensity.clinvar_changes` and `disease_families`; writes `data/cv.json`) and the waterfall ("Show all sites as a chart", `mv=waterfall`). Old addresses with `wl`, `wg`, `mz`, `ms` or `mv=waterfall` open the waterfall. AlphaMissense is noted as less reliable in disordered regions.
  - Waterfall: points ranked from the most enriched to the most depleted, with height the signed -log10 p (up: more than expected, upper-tail p; down: fewer, lower-tail p). Sites with no change sit on the lower side. The release gives the lower tail for gnomAD only; the site computes it for TCGA and DepMap with the release's own binomial, after checking that it reproduces the release's p_upper. Points are colored by O/E and a ring marks q below 0.05 (a dashed ring: fewer, gnomAD). The top and bottom sites and any the reader adds (click a point, or type a site; `wl=` in the address) are labeled without overlap. A gray curve shows the residues that are not sites on the same score. Sources are TCGA, DepMap and gnomAD. Over the whole list, one line gives the release's site set test.
  - Oncoprint: the top sites against TCGA tumors, with each tumor's coding calls per Mb. Clicking a row opens the site's card.
  - Under the waterfall, a table of the selection's sites with no change, most expected first, with the raw lower-tail p and a TSV.
  - "Test the sites you chose": up to 20 sites, added by name (H4 R3) or from a site card, each with k, expected, O/E, the raw p of each tail and a Holm-adjusted p over the sites chosen. Kept in the address; TSV download.
  - Both figures download as PDF, SVG, PNG and TSV.
- Hypermutated samples (more than 10 coding calls per Mb; [Campbell et al., Cell 171:1042 (2017)](https://pubmed.ncbi.nlm.nih.gov/29056344/)) are left out by default on the lollipops, the site card and the new page. "With hypermutated" (`hyper=1` in the address) puts them back.
- Methods › Mutation propensity and Help › Mutation propensity describe the test, its sources, the positive controls (a failed control is reported and does not block the release) and the check against permutation.
- The sites read and link the v1.7.0 release: manifests, source URLs, download links, citation files, workflows and docs. The tables the sites read before are byte for byte those of v1.6.0 (MD5 checked); the methylarginine parity is unchanged. `data_pin.json` pins the tag v1.7.0 at PTM_Pipeline 07e0e88 (the same files as the release candidate 7fd0c2b). The data DOI is 10.5281/zenodo.24429699 (concept DOI 10.5281/zenodo.22696798, unchanged): the landing page's Data lines and What's new, each site's dataset line and citation file, the README. The dataset date shown is 2026-11-21.
- The sites read and link the v1.6.0 release they declare: every input path and source URL in the manifests, the site files' marks, notes and `downloads:` (data files, README and What changed, at the v1.6.0 tag), the workflows' sparse-checkout lists, the citation files, the README, CONTRACTS.md and docs/DATA_STANDARD.md name v1.6.0 where they named v1.5.1. The tables are byte for byte those of v1.5.1 (MD5 checked); the data dictionary, README and CHANGES are the v1.6.0 ones. Left on v1.5.1: the methylarginine site's Excel workbook (its document properties differ; the sheets do not), `DECISIONS_v1.5.1.md`, the manifest input ids (`..._v1_5_1`) and the historical tests.
- `tests/test_release_version_consistency.py` fails when a site's `dataset.version` differs from the release of any input path, source URL, download link or its citation file title, outside a list of historical references; `tests/test_release_v1_6_0_matches_v1_4_3.py` checks the v1.6.0 methylarginine files against v1.4.3 as the v1.5.1 test does (which now reads the manifest's tables under their v1.5.1 names and skips without the v1.5.1 release folder).
- A protein's Download menu offers the changes not shown (TSV) whenever the protein has at least one such row (one item per list), as well as the card's link.
- The data DOI of PTM_Pipeline v1.6.0, 10.5281/zenodo.24406688 (concept DOI 10.5281/zenodo.22696798, unchanged), replaces the placeholders: the landing page's Data lines and What's new, each site's dataset line and citation file, the README. The dataset date shown is 2026-11-20.
- PTM_Pipeline v1.6.0 is tagged (f042367): `data_pin.json` names the tag. The references to the original explorer in the agent rules and the copyeditor's notes point to `docs/assets/explorer.js` at that tag.
- The data pin is a commit and a tag: `data_pin.json` names both (the tag is a `TODO(v1.6.0 tag)` marker until the owner tags the release; the workflows say so beside their `ref:`), and `tools/check_data_pin.py` checks that the workflows and manifests name the pinned commit and, once the tag is set, that `git ls-remote` resolves it to that commit (`--offline` skips the lookup). The new `data-pin` job in tests.yml runs it with `--require-tag`, so CI fails for a data release that is not tagged.
- HANDOFF.md: who owns what (website, data, owner) and how a data release reaches the sites.
- What's new: the landing page and each site's Help list the v1.6.0 additions in six short lines, from `whats_new` in landing.yml and `website.whats_new` (`title`, `items`, `doi`); the DOI is empty (a TODO in each file) until the release is tagged.
- Gene column details: a gene that is an Ensembl id shows as "unnamed gene" with the id on hover and focus (downloads keep the id), two overlapping genes ("A;B") read "A, B"; the "N changes not shown" line appears from 3 rows, below that the card offers only a small download link (the protein's Downloads menu is not wired to it).
- Methyllysine, lysine and phospho gain the methylarginine site's questions that need a run, on their own residues and where the release has the data: RNA and DNA binding (GO), proteins found binding RNA or DNA in cells (pepR-MS compendium, CAPRI, RBR-ID, Trendel 2025), RNA and DNA crosslinks in cells and distance along the chain to RNA evidence (the same sources and UniProt DNA-binding regions), next to aromatic residues (within 3 and 5, in the whole protein and in IDRs; `with.residues` Y, F, W) and the three eCLIP cell-map questions (APEX-seq, TSA-seq, Hi-C; release v1.6.0 `eclip_rna_compartments`). Not added: RBDmap and pCLAP tests and the RG/GR ones (no such data for these residues), and the distance to RNA and DNA in structures, because the release measures side-chain distances only at the site sets' own sites, so there is no background of other residues. The run records of all four sites were made again with `ptmc run` on the v1.6.0 data. Methylarginine's questions and parity rows are unchanged.
- Network cluster tooltip: hovering a cluster (or tapping its row in the phone list, or reading the table) shows its three best terms with the cluster proteins that carry each and q, the chosen one marked. `label_clusters` and `labelClusters` return them as `top`.
- Network "Highlight a term": a box in the network controls autocompletes the label source's terms of the proteins drawn and highlights the drawn proteins that carry the chosen one, dimming the rest ("39 of 215 drawn proteins carry chromatin remodeling", with Clear); in the Table view it filters the clusters and proteins. It reads the full network file when the box takes focus. The term is not kept in the address.
- Network cluster names are tested against a fixed background, not against the proteins drawn: `website.network.background` (`proteome`, the default: every reviewed human protein annotated by the label source, counted when the network is made; `site`: every protein the site's network can draw; `drawn`: the view's own proteins, the old rule). `min_term` and `max_fraction` apply to the same background, so a broad term such as chromatin organization is dropped only when it is broad in the proteome. The Python and JS twins (`label_clusters`, `labelClusters`) take the same `bg`; the per-term counts (`bg`, one number per label term, 11.5 KB for methyllysine's 3,417 terms) are in `data/network_full.json`. The default view and every selection view use it, on all four sites. Methyllysine, 30 largest proteins' selection views: clusters named by genes 20 of 34 before, 1 of 34 after; histone H4's 38-protein cluster, "heterochromatin formation" (q 0.11) before, is "chromatin remodeling" now. The network labels are not among the parity rows of `tests/test_parity_v1_4_3.py`.
- Gene in variant rows: the release's change tables name the gene of each row, and the Cancer cell lines and tumors and Germline variants cards show a Gene column for a protein that several genes encode or whose rows name more than one gene (for any other protein the page's title is the gene, so the column would repeat it); the site card's counts add the genes up. `gene: <column>` on a `change_counts` or `variant_counts` entry, and the `residue_changes` format counts per gene when a `gene` column is mapped. The germline lists keep their lazy columnar files with the gene dictionary-encoded, and the table shards write a column that repeats a few values (the gene, the new residue) once. Each card has a Download button for every row of the protein, with the gene.
- Variants not shown: a protein page whose cancer or germline rows the release leaves out (`variant_changes_excluded`: the source's residue differs from UniProt's, or the position lies beyond the sequence) says "12 changes not shown: the source's residue differs from UniProt's" under the card and offers those rows as a TSV. The counts travel in the table shard (`_xc`) and the rows in the lazy `data/g` files; the rows kept are those whose source or UniProt residue is one of the site's. New `website.protein.card.excluded` and `include_any` on a table (CONTRACTS.md).
- Region links (`#protein/ACC/a-b`) are written and read in the shown numbering (a histone or a Met-less protein without its first residue); a span that ends past the shown length can only be an older link in UniProt's frame and is read as such (an older link that still fits is read as shown: the two cannot be told apart). The page's crumb shows the shown range.
- The interaction partner lists and `data/partners.json` name a multi-gene protein by its short name (H4, not H4C1); every gene still finds it.
- Cancer card histogram: the labels of its reference lines ("median of common essentials", "no effect") stand on separate rows when they would meet.
- Network cluster table: names read as the figure's and the phone list's do ("Unnamed: H3C1, H3-3A", a weak term with its q), without the old "no term holds for enough of it".
- Pin PTM_Pipeline at f042367da8aac9746559f64a597ce031a2b6c05f, the final v1.6.0 (untagged): the workflows and the five inputs manifests follow, with the new MD5s of the 20 changes tables (they gain a `gene` column); `variant_changes_excluded_v1.6.0.tsv.gz` is in every sparse checkout. The data DOI of v1.6.0 is not minted yet: `sites/landing.yml` and each site file carry a TODO where it goes once the release is tagged.

- Methylarginine counts TCGA and DepMap changes at every arginine, like the other sites: the Cancer cell lines and tumors card has its known-sites or all-arginines switch and the site card shows the count beside the protein's average (`card.change_counts` from the release's R tables, the same rows as the arginine tables its questions read; `card.changes` is replaced). No statistic changes.
- The four human sites show the same protein-page cards, in the same order, wherever the release has data for the residue. Methyllysine, lysine and phospho gain the cards methylarginine had: Where in the cell, Location and condensates (Human Protein Atlas, CD-CODE), Disease associations (UniProt, Open Targets, Disease Ontology, DisGeNET) and Other PTMs (the map's context marks, counted near the site). Perturbations, Experiments and Clustering stay on methylarginine: the release has no table of them for K, S, T or Y (`tests/test_site_consistency.py` lists the exception). Display only; no statistic changes.
- The protein page has one layout on all four sites: the five groups (Overview and map; Sites; Binding and contacts; Context, with the This protein / Dataset context switch; Structure and sequence), `order`, `headings` and `context` of methylarginine, with the map and "Where in the cell" open. Methyllysine, lysine and phospho also get the headline fact cards under the map (`website.protein.facts`).
- The RNA and DNA interactions card of methyllysine, lysine and phospho has the tabs methylarginine had: runs of residues bound in structures, JASPAR DNA profiles, RNA Bind-n-Seq and eCLIP (release v1.6.0 supporting tables), and their Interactions tab has "Preferred RNA and DNA, by protein". Measured peptides and extents stay out.
- Site card and Sites table: methyllysine, lysine and phospho hide the three questions that repeat a block above (changes in tumors and cell lines, ClinVar pathogenic variants, gnomAD variants), keep four questions in front and the rest behind "Other questions", and offer the RNA/DNA contacts, nearest other mark and changes-in-cancers columns of the methylarginine Sites table.
- `website.protein.cards.other_ptms.table` is optional on a site with `context_marks` (the card counts them, as the map's legend does); `ptmc check` asks for the table only without them.
- Network cluster names: a cluster that no GO term names at q <= 0.05 (a selection's own proteins are the background, so the partners of a histone find little chromatin significant: methyllysine, H4 and its 193 partners, 38 proteins named by their genes) is now named by its term of the smallest p (p <= 0.05, holding for a quarter of the cluster), with its q after the name ("heterochromatin formation · q 0.11"); a cluster with no such term reads "Unnamed: H3C1, H3-3A, H3C15". New option `weak_p` (0 turns it off). No statistic changes.
- Methylarginine shows germline variants at every arginine too (ClinVar and gnomAD v4.1 from the PTM_Pipeline v1.6.0 release folder, commit c0d90e2): a "ClinVar pathogenic variants" and a "gnomAD variants" question, a line on the site card, and the Germline variants card with the known-sites-only or all-arginines switch (its lists read when the card is opened). Display only: no statistic, table or parity row of the methylarginine release changes (the two questions are new rows beside the reference's). The R tables are added to the manifest and the workflows' sparse checkouts; ClinVar and gnomAD are credited in the citation file, the card notes and Sources. A protein with no methylarginine mark has a light page without this card.
- Layout of the germline and cancer cards: the "Count" label of the known-sites switch sits inside the pill instead of over its first button, the germline tables get the card's width (one source a row until the card is wide enough for two), and the link column and the first cell are no longer clipped.
- Germline variants load when the card is opened: the ClinVar and gnomAD rows of the methyllysine, lysine and phospho sites leave the per-protein table shards for files of their own (`data/g`, columnar and dictionary-encoded, allele frequency to three significant digits), and the shards keep one count per residue for the site card's line. New `lazy: true` on a `variant_counts` source (CONTRACTS.md). No row or column is dropped.
- Site numbering: every view numbers the histones, and the proteins whose UniProt entry records the initiator methionine as removed, without that methionine (histone H3.1 K36, not K37), in the card, map, variants, regions table, IDR tables, Sites page, search and links; downloads keep the UniProt position beside the shown site. Statistics are unchanged.
- Histone H4 and every other protein numbered without its initiator methionine: the Sequence card starts at residue 1 (the Met is left out of the count, the sequence and the FASTA copy and download, which say so), and the glance strip, the protein map (axis, default range, "residues a–b of n"), the region pictures, the structure chain ranges and labels, the cancer card's change column (K20E, not K21E), the conservation figure, the "Other marks nearby" row and the Interactions page's site links use the same frame.
- Proteins that several genes encode (histone H4: 14 genes) show one short name (H4) in the page title, card titles, network and labels, with "Encoded by 14 genes: H4C1, H4C2, …" under the title; every gene still finds the protein in search and links. A site file sets it with `website.protein.genes` (a table of genes per accession, and optional `short` rules; without one the short name is the common start of the genes).
- Search finds a protein by its previous and alias gene symbols too (HIST1H4B, H3F3B, H4-16 open histone H4 or H3.3): `website.protein.genes.symbols` names a staged table, `sites/data/hgnc_symbols.tsv` (HGNC complete set, CC0, built for the proteins of the sites by `tools/stage_hgnc_symbols.py`).
- The landing page's "Find a protein" search uses the site search's names and ranking (one script, `kit-names.js`): a protein several genes encode reads "H4 · Histone H4, 14 genes", and every gene, previous symbol and alias finds it.
- Change names in the methylarginine Sites data (R4C, R80*; `position_tokens` on the attribute) and the neighbors listed under "Other marks nearby" (K8, not K9) are shown in the protein's own numbering.
- Cancer card: in "all candidate residues" mode, residues that are not marked sites now use the same numbering as the rest of the page.
- Landing page: the whole card opens its explorer again, including the "Explore … →" button and the card body; a positioned color band had confined the card link to the band.

- Interactions tab and protein pages, simpler: a table shows one line of counts per kind or group and keeps its rows behind "Show all rows" (ten at a time); a forest of more than ten tests shows eight and the rest behind "Show all tests"; the method sentence of a forest is behind "Method". The writer line of a site card lists eight partners and counts the rest.
- Who binds the residue: the records are split under "binds it modified" (methylated, acetylated or phosphorylated, where the structure or record has the residue in that state) and "binds the residue, unmodified or in another state", on the Interactions tab and the site card of all four sites (`rollup` in `website.pages[].groups[].sections[].blocks[]` for a table with `group_by`, and in `website.protein.card.records`). The methylarginine tab now lists the unmodified binders too.
- Tiles that summarize several tests quote the significant ones only, with how many of the tests that is and the largest q.
- Cite pages list the papers behind each interaction source a site shows: PDB, PDBe-KB, SIFTS, ProtVar, AlphaFold DB, IntAct, STRING, Complex Portal, GO, the pepR-MS compendium and its four re-analyzed datasets, CAPRI, RBDmap, pCLAP, RBR-ID, Trendel 2025, RNA Bind-n-Seq, HTR-SELEX, JASPAR and eCLIP. Titles, pages and DOIs were checked against Crossref.
- Click audit and button fixes: `tools/audit/clicks.js` clicks every control of the landing page and of each site's routes (optional, not in CI). Slow downloads show "Preparing download…" on the visible Download button; the site switcher keeps the open tab when the other site has it; on a phone the header band is about 150 px; an Ensembl failure says "Ensembl is unavailable right now" with Try again.
- Search by name: protein sets and ontology terms (GO biological process, Reactome, PANTHER, condensates, cell compartments, Disease Ontology, DisGeNET terms and families) are found by name, synonym or ID (GO:0008380, DOID:332), listed by source with their number of proteins; choosing one adds a readable filter chip, kept in the link. The index (`data/search/terms.json`) is built with the site and read when the search box is first used. Yes/no attributes are offered by their label, not their key.
- Wording and names (no statistics row changes; text in the statistics table is only displayed differently):
  - Key findings leave out circular motifs: new `key_findings: false` on a question or on a motif family (lysine's SUMO consensus, phospho's polo-box); their tiles still show them. A protein-set finding reads "P-body proteins are methylated 2.7x as often as other proteins".
  - The Download page says why the site analyzes fewer sites than the release table holds (both numbers); the Methods Data section says which UniProt releases the sequences and the context marks use (`website.methods_note`).
  - Site names follow one pattern: Methylarginine, Methyllysine, Modified Lysine, Phosphorylation Site Explorer (was "Lysine Modification Explorer" and "Phosphosite Explorer").
  - American spelling is shown for source names (defence, signalling, tumour, tetramerisation, ...); matching, links, downloads and the data keep the source's names.
  - Dates are ISO (2026-11-19) wherever a reader sees one.
  - The control badge reads "Doesn't hold with high-confidence sites (n = 83)" instead of "fails control: ...".
  - One name per action from a shared list in the kit (`K.ACT`): Details, Filters, Reset view, Show more / Show less; "More questions" is "Other questions" and the selection's "More actions" is "Selection actions". No behavior changes.
  - The landing page shows the paper DOI, the data DOI (and all versions) and the data release (`references` in landing.yml).
  - The Help glossary has one shared list in the kit (IDR, aa, PRMT, RGG, Janus, polyampholyte, FCR, NCPR, ChEP), shown on each site that uses a term.

- Methyllysine, lysine and phospho sites show germline variants at every candidate residue (ClinVar and gnomAD v4.1 exomes; PTM_Pipeline v1.6.0 release folder, commit c0d90e2, PR #36): a "ClinVar pathogenic variants" and a "gnomAD variants" question, a line on the site card with the count beside the protein's average per residue of that kind, and a Germline variants card on the protein page (ClinVar classification, review stars, conditions and link; gnomAD allele frequency, homozygotes, highest group and link) with the same known-sites-only or all-candidate-residues switch and flag ratio as the cancer card. New card block `variant_counts` and card `germline` (CONTRACTS.md); ClinVar (NCBI, public domain) and gnomAD (CC0; Chen et al., Nature 2024) are credited in Sources and the citation files. Methylarginine is unchanged.

- Methyllysine, lysine and phospho sites show cancer changes at every candidate residue (TCGA MC3 tumors, DepMap 24Q4 cell lines; PTM_Pipeline v1.6.0 release folder, commit c0d90e2, PTM_Pipeline PR #36): a "Changes in tumors and cell lines" question, the site card's count beside the protein's average per residue of that kind, and a Cancer cell lines and tumors card on the protein page with a switch between known sites only (the default) and all candidate residues. New table format `residue_changes` and card block `change_counts` (CONTRACTS.md). The workflows are pinned to c0d90e2; methylarginine is unchanged.

- Pin PTM_Pipeline v1.5.1 at its release commit 9a03d54 (tag v1.5.1; same tree as 7ae9a02, no md5 changes). Every site cites the release by its version DOI 10.5281/zenodo.24373077 (published 2026-11-19), with the concept DOI 10.5281/zenodo.22696798 for all versions; methyllysine, lysine and phospho now carry the data DOI. Human-facing source links name the tag.

- Pin PTM_Pipeline 7ae9a02 (v1.5.1 with the corrected release README; no data file differs from 8b8e233).

- CI: the test jobs check out `releases/v1.5.1/release.json`, which the v1.5.1-matches-v1.4.3 test reads.

- Every site reads PTM_Pipeline v1.5.1 (commit 8b8e233): methylarginine too, whose v1.5.1 data are byte for byte those of v1.4.3 (the six interaction tables under methylarginine_ names). Workflows and the inputs manifests are pinned to it; the parity test reads the v1.5.1 copies; a new test checks that those files equal the v1.4.3 ones.
- Controls: a control on a part of the marks that counts fewer than `min_marks` marks (default 100; methyllysine has 83 high-confidence sites) shows no result, verdict or badge; its page and the Controls table say "Too few high-confidence sites to test (n = 83)."
- Lysine site: the unused acyl types (phosphoglyceryl, biotinyl, lipoyl; no rows in the release) are removed, and the single-study Akimov and Hendriks questions (nearly identical to the all-lysines ones, as those studies are 99% of ubiquitination and SUMOylation sites) are dropped, leaving the one that compares the two studies.
- High-confidence control on the lysine site is counted per modification: a lysine qualifies for a modification (acetyl, each other acyl type, ubiquitin, sumo) only if two independent studies report that modification, and studies of different modifications are not pooled (new `per:` key of `distinct_units_at_least`). Lysines with a high-confidence modification: 1,938 (was 18,097).
- Fixes: the Sites table "3D" button opens the viewer (it threw an error); a link with a filter term waits behind the loading indicator instead of showing the unfiltered table first; Compare sets no longer says it is not filtered by the selection when the selection is set A; on a phone, "Where in the cell" fits the screen, summaries show a pointer cursor, and the Overview buttons, menus and links are at least 44 px high on touch screens.
- Reader-facing text: no raw column or file names in the lower-confidence tooltips and the Sources table, "Ser or Thr" and
  PubMed IDs keep their capitals, "h 0.0" has no minus sign, the page PDF foot carries the full page link, the data
  sources, the version and the license, "PTMcontext" in the README title and the landing footer, and the agent rules
  state the 17 November 2026 decision that CPLM 4.0 is excluded.
- Docs: docs/DATA_STANDARD.md, the standard for adding data (gate, required metadata, validation, independence, provenance, versioning rule, checklists), with a contributor kit in templates/contribution/ (metadata sheet and `ptm-sites/1` sites file); linked from README.md and ADDING_DATA.md.
- CPLM 4.0 removed: the methyllysine, lysine and phospho sites read PTM_Pipeline tables rebuilt without it (methyllysine 5,746 rows, acetylation 4,597, lysine acylation 8,008, ubiquitination 63,480, SUMOylation 40,249). The cplm_evidence attribute, filter, chips and column, the CPLM-only and Dat. variants, and every CPLM credit, citation and note are gone; the workflows pin the new PTM_Pipeline commit and the input MD5s follow.
- Controls: the methyllysine, lysine and phospho sites repeat their disorder, charge and (where the site has one) motif questions with only the sites at least two independent studies report (control "high-confidence sites", as on the methylarginine site). Only experimental records count; a study is a PubMed ID or a direct dataset (Berryhill 2023, Ochoa 2020, Hendriks 2017, Akimov 2018), so a database counts only through the papers it cites and Ochoa 2020 counts once. New marks_where condition distinct_units_at_least (CONTRACTS.md). No release row changes.
- American spelling in the text a reader sees: the network address is written `color=` (`colour=` in older links is still read), the Color menus and the gray of small clusters, `ptmc inputs record --license` (`--licence` still works), and the docs.
- Audit: tools/audit/content.js follows every in-site link and "See in network" / "Compare with" button of a built site (and, with --landing, the landing cards and search results) and reports the ones that land on an empty page for a non-empty selection. Optional; not a CI job.
- Network: a selection made of a filter or a word (for example ALS/FTD gene) is drawn from what it holds once its data has arrived, so an address with a colour or cluster setting no longer shows "nothing to draw".
- Interactions on every site: the methyllysine, lysine and phospho sites have an Interactions tab, and their protein pages and site cards show what binds each site. The evidence: PDB interfaces with proteins, RNA, DNA and other copies of the protein (PDBe-KB); the RNA or DNA within 4 Å of the side chain in each structure, with the bound sequence, and the sites that touch it through a neighboring residue; residues crosslinked to RNA or DNA in cells and CAPRI and RBR-ID peptides; and, for each PDB entry or study, its method, its paper and what the entry models at the site (unmodified, or acetylated, methylated or phosphorylated). The tables are PTM_Pipeline release v1.5.1 (`<site>_site_interactions`, `_site_interaction_records`, `_nucleic_acid_contacts`, `_nucleic_acid_near_sites`, `_residue_evidence`), made by its residue-generic step from published sources only; predicted complexes, IntAct records and enzyme-substrate records are not in them, and no test is run on them. The methylarginine site is unchanged. The sites read PTM_Pipeline at commit b5e8566.

- Loading: a view that waits for data (selection data, tables, protein pages, network) shows a small spinner with a short text in the area being filled, only after 300 ms, as a live status (still, not turning, under reduced motion). The landing page does the same while its protein search index loads.
- Share against size (funnel plot): point names are placed by one label placer (right, left, above, below, diagonals, then a leader line at growing distance) that keeps clear of other names, dots, tick labels, axis titles, reference labels, limit curves and the frame; a name that fits nowhere is left off, listed in the note, and stays in the table and the hover.
- Where in the cell: the maps open on "Above or below the average" on all four sites (website.cell.default_view; without the key, average).
- "Compare with…" buttons open the Compare sets page with the current set as set A (the selection bar, the highlighted list, saved selections, the row pop-ups and the question pages); where no comparison is possible the button is hidden.
- Protein map: the charge track is drawn on a fixed -0.5 to +0.5 axis (95% of rolling means lie inside it), with a dot where a mean goes beyond, so its curve fills the track about as much as the hydropathy curve.
- Exports (PDF, SVG, PNG) carry the full address of the page they came from, with its view, filters, protein and section, in the credit lines; in the PDF it is a clickable link. The printed page foot has the address with its hash too.
- SVG exports: a protein-map row label that wraps onto two lines gets proper line spacing and its row more room; the regions figure's share and count labels no longer meet; the cell funnel's point names keep off the tick labels, and its gridlines are cut where a name stands.
- CI: a newer push cancels the test run still going for an older commit on the same branch or pull request.

- Network exports: links no longer run under a gene name or a cluster name (they are cut where they pass under it), in SVG, PNG and PDF.
- Network export: gene names are given more room, so two names no longer overlap.
- Where in the cell, for a small selection of proteins: each compartment says "Found here · k of n proteins" (also in the hover).
- Header logos: the letters are drawn with a middle weight between the thin and the favicon letters.
- The citation titles of the four sites say they are part of PTMcontext.
- Protein page Sites table, compact rows: the methylation state shows as a small coloured dot with short text; the full pill stays in the comfortable view and the site card.
- Network: node size is the density of sites, sites per 100 of the protein's own candidate residues (the residues of the mark, counted in its sequence), by default; the number of sites is the other choice (`size`, address `size=sites`). The key, the tooltip and the exported PDF, SVG and PNG say which.
- Network: new colours, the abundance decile (1 to 10, one hue from light to dark, the deciles the statistics use as strata) and, for methylarginine, RNA, DNA, both or neither binding from published sets only (GO with experimental evidence, pepR-MS, CAPRI, Trendel 2025); both sit in the keys of the exports. A protein's tooltip always shows its density, abundance decile and binding class.
- Network: enzyme role (writer, eraser, reader) is now an outline on those nodes (solid, dashed, dotted ring; two rings for more than one role), on by default, combinable with any colour, with its own key entry and `outline=none` in the address. `kind: role` moves from `color_by` to a new `outline` block.

- Cell funnel plot export: the labels of the reference lines (overall share, 95% and 99.8% limits, and the widened limits) are spread apart and no point name sits across a limit curve.
- SVG exports: the two lines of a wrapped label no longer touch; the test line under a row of a forest tile no longer sits on the grid lines; the network's cluster names, protein names and links, the diagram of IDR states and the cell figure's value lines no longer overlap.
- Logos: the header marks of the four sites and the landing page are drawn with finer lines, a thicker lens ring and a tapered, rounded handle, and the landing mark's dots are larger, staggered in two rows (one per card, up to six). The favicon keeps the bold drawing: new `website.favicon` (and `favicon` in the landing config) name it; without it the logo is used.
- The brand is written PTMcontext (landing title, brand line, page description).

- Logos: the header marks of the four sites and the landing page are drawn with finer lines, and the landing mark's dots are larger, staggered in two rows (one per card, up to six). The favicon keeps the bold drawing: new `website.favicon` (and `favicon` in the landing config) name it; without it the logo is used.

- A test checks that every PTM_Pipeline file the Pages build reads is also checked out by each CI test job.

- CI: the unit-test job checks out the STRING and Complex Portal tables the network needs; the Overview's "all tests" link goes straight to Methods → Every test instead of the retired #statistics address.

- Protein page: "Across all" in Protein classes and pathways draws each question as the Overview's forest-plot tile (the protein's own sets, highlighted, with fold, interval and the test within abundance deciles), and questions where the protein is in no set are one line; the sites table opens in compact rows (one line each), with the toggle offering the wrapped view.
- Network links show where they come from: STRING physical links (solid; split into an experiments and a curated-databases type, the second lighter, when the table has those score columns), Complex Portal complexes (thick, tinted) and an optional STRING functional layer (dashed, faint, off by default, left out when its table is missing). The key has a checkbox for each type and a sample line drawn as the links are; hovering a link names its sources, channel scores and complexes. The address lists the types by name (`sources=string_physical`), defaults omitted. YAML: `channels`, `name`, `style`, `default`, `optional` and `kind: functional` in `website.network.edges`.
- Network: the area of a node follows its number of sites (up to 41 sites, then capped), with a size key; the exported PDF, SVG and PNG carry the size, link-type and colour keys.
- Plain names: the result pop-up's "Open question" button is now "Details" (same as the tile's link); the "Roles in condensates" tile is "Driver or client in condensates", so it no longer reads like the Biomolecular condensates tile.

- Overview: a selection too small to test draws where its own proteins are found in the cell and nucleus (the protein page's card, one protein or several, with no statistics), not the whole dataset's tested maps; the "Showing the whole dataset" line no longer counts the cell.
- Figure PDF and PNG: text is set in the site's own fonts (Inter, IBM Plex Mono for sequences), embedded, loaded only when a file is made; text that would run past the page edge is shrunk or moved in; Screen is listed before Paper, and file names no longer end in the print width.
- The full header (title, search) shows at the top of every page, not only the Overview, so scrolling back up looks the same everywhere. `website.header.compact: true` restores the slim band off the Overview.

- Overview: the glyph of the "Which factor matters most?" tile (the arrow and its hidden words) is drawn, not shown as markup.
- Overview: tiles sit in a grid of columns of 320 px or more (three across on a desktop, one on a phone); count and cell tiles take two or all columns.
- Compare sets: a press on a result no longer moves focus off the search box, so the option is chosen in every browser.
- Network cluster names: when no term holds for `min_coverage` of a cluster, the significant term of the smallest q names it, written with its share ("chromatin organization · 18%"); a cluster with no significant term keeps its three busiest proteins. New `network.thin_term` (`best` or `genes`).
- Sticky bar: the toolbar is in full whenever the page is at its top, on every page, and a new page starts its scroll tracking afresh.
- Network: the address uses readable names (`#network?clusters=12&colour=disorder`; `clusters`, `colour`, `score`, `top`, `sources`, `names`, `minsize`, `view`, `zoom`), earlier short names still open; Download has "Copy link".
- Protein page: opening a section, or jumping to it from the sidebar, sets the address to it (`#protein/FUS/structure`, `/conservation`, `/interactions`, ...); closing it takes the section off again, and loading such an address opens the page at that section. The older `p-` keys still work.
- Figure panels: the site alignment and sequence logo draws with no search or filter set (it showed no marks). Conservation across species is on for the methyllysine, lysine and phosphosite sites too (`website.protein.conservation`).

## 0.5.0 (2026-11-15)

> The same tabs in one order on every explorer, and one footer.
> One Download menu for every figure: PDF, SVG, PNG and TSV.
> A Network tab and an Overlap page.
> Faster loading: selection data in parts, fonts shipped with the site.

- Plain wording: Key findings read as sentences ("Methylarginines are more common in RGG (21× other arginines)"), tile answers read "More often in X (2.1×) and Y (1.8×)", "How to read", "What this explorer is" and "How this explorer is made" became Details, About and Software and build, and "read live" became "when the page opens". Help lists the site's terms and abundance deciles. Ids, keys and search syntax are unchanged.
- Navigation: the same tabs on every explorer in one order (Overview, Proteins, Sites, Interactions, Compare sets, Network, Methods, Help); a tab whose data a site lacks is greyed out with its reason on hover (`website.tabs.<page>.empty`). Overlap is renamed Compare sets (`#overlap` stays, `#compare` is an alias). The All tests tab is gone: its table is the "Every test" section of Methods, which has five parts with addresses of their own (`#method/tests`, `/controls`, `/sources`, `/cite`, `/download`); `#statistics` redirects to `#method/every`. Badges and the tile popover link to `#method/controls`.
- Navigation: the sticky bar is one line with a "More" menu and the switcher always in view (the counts variant is removed); one footer (Cite, Download, Methods, Keyboard shortcuts, Source code, Data DOI, Privacy, Theme) on every explorer and the landing page; a Key findings strip at the top of each Overview (`website.overview.key_findings`); sidebar entries are real addresses (`#overview/<question>`) named as their tiles are, and the Overview's sections follow one shared order (`config/overview_groups.json`, `website.overview.group_order`); Help is one short page, the rest is under Methods; the Test switch says what it changes and marks the tiles it changes.
- Protein page, Where in the cell: one row of controls (a Map chooser, all maps or one; Show the dataset, which shades every compartment by the site-wide fold and outlines this protein's) and one Download for the card, with Both, Cell or Nucleus chosen inside it; a Method link beside a Download is small text, not a button.
- Phone and accessibility: Back closes the open drawer, which holds focus and scroll and has a 44 px Close; tap targets of 44 px on touch screens; hidden text for glyph-only marks; no button inside a question row; named filter lists; control borders at 3:1; `th scope` on tables.
- One Download menu for every figure (`kit-export.js`, `website.export`): PDF, SVG, PNG and TSV (CSV on request), at two sizes, Screen and Paper (180 mm), with the formats, their words and the sizes set in the site file. The Network view and the Overlap page use it in place of their own buttons and frames (both still lay out again at the width of the size chosen); the Overview tiles, the question, count, cell and IDR figures, the protein map, the partner network and the table figures take the size through the same export path. The PDF is a vector drawing of the figure with its text as text, in a page of its size.
- The visible credit strip of an export no longer prints the commit, the FASTA MD5 or the page's address; they are in the SVG metadata, the PNG text chunks, the TSV `#` lines and the PDF's properties, which also carry the citation and the version.
- "PDF of this page" and "Print this page" in one page menu on the protein pages, the Overview, the Method page and the website pages; a print stylesheet that hides the header, sidebar and buttons, keeps the figures whole and starts each section on a new page.
- `website.network.controls` no longer has `preset`: the size is chosen in the Download menu.
- Speed: the selection data is written in parts (`data/sel/`: a core, marks by protein in the Sites page's order, each protein's sets, and the parts only a test needs; CONTRACTS.md, "Selection data in parts"). A protein page reads only its own file; the Sites page with no selection reads its first page from the first files; everything else reads the whole in a worker, with a busy bar, a file at a time. The statistics are unchanged.
- Speed: `ptmc pages` moves the statistics table and the classes' labels out of each index.html into `data/statistics.tsv` and `data/labels.json`, which the page preloads.
- Speed: the fonts (Inter, IBM Plex Mono and Serif, SIL Open Font License) are files of the kit, not a request to Google Fonts; a site's own `website.fonts.stylesheet` still wins.
- Network: a click on a protein pins it (its partners and their clusters stay lit, a panel holds its card: cluster, sites,
  partners in and out of the cluster, the term with k of n and q, the domain class), a second click opens its page,
  Shift-click pins up to five, Escape unpins. The downloads (SVG, PNG, PDF; slide or paper) make a figure of the pinned view,
  cropped to the neighbourhood, with the cards beside or under it. Every setting is kept in the address. A selection of
  one to three proteins is drawn with their partners. The status line says how many of the top N proteins are drawn, with
  the number of proteins beside it; a number of clusters that cannot be reached says what the closest is.
- Network view: zoom and pan (the buttons − + Fit pinned Reset, Ctrl or Cmd with the wheel, drag, pinch), kept in the address.
  An export frames the pinned proteins, their partners and every cluster they touch whole, with a margin (Fit pinned), what
  is on screen, or the whole network; a dashed frame shows it for two seconds when it differs from the view.
- Network cluster names: a term names a cluster only if it holds for a quarter of it (`min_coverage`), no term names two
  clusters, and a cluster no term fits is named by its three busiest proteins; the key says how many proteins hold the
  term. "See in network" gives the real reason when a protein is not drawn and is not shown for a protein with no
  partners; Find genes counts distinct proteins; the figure on a phone has zoom buttons and larger touch targets.

- Overlap page: two named questions with one switch. *Do these sets share more proteins than chance?* tests the overlap of the sets themselves, pair by pair, among every protein and among the proteins with sites (expected overlap, fold, hypergeometric test, Benjamini-Hochberg across the pairs); *Are the proteins in each region modified more often?* is the earlier region test. A sentence above the figure states the result. Full set names, picker grouped by source with sizes, a one-line statement of what is counted, and a Methods link.
- Yes/no attributes (true/false, yes/no, 1/0) read as plain terms: the attribute's label is the chip and its `query` word (default: its name; `als_ftd` for the ALS/FTD gene attribute) the search text, with no value. `als_ftd_gene:true` still works in older links and is never shown.
- Landing cards without the "Strongest result" block and the italic question line; `card: {result, question}` in the landing config brings them back (default false).
- A small brand line (the landing config's `title`) above each explorer's name links to the landing page; the header's "All sites" link is gone, the sticky bar keeps it.
- Protein page fixes. The Other PTMs card is read from the same marks and counts as the map's legend. A context mark with a score subset (phosphosites) draws every mark at first on every site, the score cut an option (`subset.default: subset` keeps the cut first); the legend counts what is drawn. A failed ortholog lookup says "Ortholog data could not be loaded" with a retry (the request used a type Ensembl does not accept, and an HTTP error no longer reads as "no ortholog"); AlphaFold DB's 404 is "no model". The tile captions are visible again (a hidden-label rule shared their class name). The protein's sets sit under an "Across all <marks>" heading, as dataset-wide results; the organelle IP and CD-CODE stress granule sets carry their source in the name. Network "Find genes" reads the main search's other names (TDP43) and keeps the genes in the address (`nf=`).
- Selection retests say why a row is shown and not tested (made with the question, the selection's own classes, a
  selection of whole proteins against the other marks, named proteins, too small, or a selection defined by the class a
  question tests, such as a source filter whose every site carries the mark a same-lysine question asks about). A gene
  list compared with the other marks draws its shares instead of an empty card; How does it differ and Enriched
  features give that reason instead of "too few" or "0 of 0 features".
- One measure per result: a question's page and its figure draw the fold, as the tile does, with the test's odds ratio
  beneath each row; a protein's page quotes the main questions' fold (no control), and All tests names a control's rows
  as a control. Effects are named by their test (a protein set's odds ratio within abundance deciles is no longer called
  within-protein); the statistics and question downloads add a fold column and describe a, b, c and d for each kind of
  row; an infinite odds ratio's log2 prints as a bound.
- A tile with no row at 1.1x says how many rows are significant but under 1.1x in fold, and their hover says why. The cell
  card names the parts its lists show as less often when no region differs.
- Overlap: the term box is a keyboard combobox (ARIA 1.2); a set offered by two questions is listed once, and terms that
  share a label show their source; a term made of sites (a selection, a gene list, a class of sites) is counted, not
  tested.
- Search and selection bar: Escape closes the suggestions and puts back the search as last committed, never clearing
  it; the search's x, the chip's x and Clear all offer Undo. The chip leaves out names not in the dataset and opens the
  Filters; Save takes its name in the menu, not a browser prompt. In Compare mode the cell card says it shows all sites.
- A change of selection shows "Updating: testing N sites again" at once, and on the Overview the retests run one
  question at a time, giving the browser back between them; How does it differ is compared only when opened, also in
  slices. On the lysine site a source filter held the page for about 38 s; it now shows the note within 0.1 s and no
  task runs longer than about 0.7 s.
- A link whose search names a protein attribute read on demand is resolved again when that attribute arrives, instead
  of showing an unmatched term until the next navigation.
- Overlap page (`website.overlap`): two to four terms (protein sets, classes, reader families, enzymes, the selection, a gene list) as rows of regions (a membership matrix, a split size bar, the share with sites against all reviewed proteins with its 95% interval) and, for two or three terms, an area-proportional diagram, with proteins, proteins with sites, fold, a hypergeometric test against all reviewed proteins and Benjamini-Hochberg q for each region; also for sites, enzymes and readers. A "Compare with..." button on the rows of protein-set questions. Reader families (Tudor; chromodomain, PHD, MBT, PWWP; 14-3-3, SH2, BRCT; bromodomain, YEATS) are listed in the site files with their Pfam and InterPro ids.
- Overlap terms from GO biological process (propagated annotations without computational-only evidence, 5 to 5,000 proteins), listed by name, GO id and size; one generic `term_sources` entry in the site file (data from PTM_Pipeline's staged GO tables; cite Gene Ontology Consortium 2023 and Ashburner et al. 2000).
- `ptmc run` writes `overlap_members.json` (every protein of each set) for the questions an Overlap block names; the statistics are unchanged.
- Controls: a site file can repeat questions with one change each (`controls:`), and each question's page shows its
  controls beside its result (holds, weaker or lost), not as Overview tiles. The changes: a part of the marks
  counted by independent groups (`distinct_at_least`, with one laboratory's studies counted once and databases not at
  all), the other marks on neither side (`marks_outside: left_out`); proteins set aside (`without_proteins`); only the
  residues in a detectable tryptic peptide (`only_in: {digest}`). The Method page lists them. A result that fails a
  control (lost or reversed; `website.overview.control_badges`) keeps its tile row, with a muted badge naming the control
  that opens its Controls table.
- Methylarginine site: motif, disorder, IDR charge and aromatic-neighbour questions on the high-confidence sites (at
  least two independent studies) and the motif and disorder questions on the sites found without methylarginine
  antibodies; the near-modification and IDR charge questions inside IDRs. The release's rows are unchanged.
- Lysine and methyllysine sites: the same-lysine pairs and chromatin probability with the histones set aside; the
  near-modification and IDR charge questions inside IDRs. Lysine and phosphosite sites: disorder, structure, domain
  class and IDR charge counted only in detectable tryptic peptides.
- A flags question (motifs) may count a part of the marks or only some regions: the run lists the marks it leaves out.
- New Network tab (all four sites): the proteins with sites as one network, with STRING physical links and curated
  Complex Portal complexes as edges, grouped into Louvain clusters, each named by its most enriched GO biological process
  (q on hover; a menu names them by Reactome pathway instead). A GO term counts only if it lies at least three steps below
  the root, annotates 5 or more and at most 20% of the network's proteins, and rests on evidence other than IEA; the
  smallest q wins, and equal q goes to the deeper term. Long names are shortened in the figure only.
  Colour by cluster or by the share of sites in disordered regions, the domain class, and (phosphosites) the kinase and
  reader motif classes. A selection is clustered again in the browser. Table view, SVG, PNG and TSV exports, a
  tile on the Overview. For the code: `website.network` (schema, CONTRACTS.md, `ptmcontext/web/network.py`,
  `kit-netcore.js`, `kit-network.js`). The sites read PTM_Pipeline at commit 4557062 (the merge of its pull request 24), which stages
  the GO biological process tables (`inputs/annotation/go_bp_human_2026-11-04.tsv` and `go_bp_terms_2026-11-04.tsv`; GO
  Consortium, Genetics 224:iyad031 (2023), doi:10.1093/genetics/iyad031; Ashburner et al., Nat Genet 25:25 (2000),
  doi:10.1038/75556; CC BY 4.0); the CI and Pages checkouts are pinned to it.
- The Network figure is laid out in groups: every cluster has a region of its own, clusters of look-alike colours are
  kept apart, links between clusters are drawn as one band per pair, names sit beside the regions in a short form, and
  hovering a protein or a cluster lights what it is joined to. The default figure is laid out when the site is built; a
  phone gets its own portrait layout with numbered badges and a list. A Clusters menu asks for a number of clusters. A GO term
  must also annotate at most 1,500 proteins of the proteome to name a cluster. The exports (slide, or paper at 180 mm)
  carry a title that is a claim, one sentence, a key and a short credit; commit, file names and address stay in the file's
  metadata. Cluster slot 6 is now a brown. The controls are one row (Clusters, Colour by, Find a gene, the buttons and the
  downloads) with the others under More options, closed; the summary and the key share one line above the figure, so that
  the figure starts on the first screen of a laptop.

- Network: the Colour by menu offers the share of sites in disordered regions (five steps of the style guide's blue), a **See in
  network** button on every protein page opens the network with that protein shown, its cluster lit and the drawing zoomed
  to it (the address is `#network?p=<accession>`; a protein outside the default view makes the page draw more proteins or
  only the protein and its partners, or says why it is not there), and under the button a small drawing of the protein among
  its cluster. The button carries the selection and filters. Find genes takes a pasted list and counts and lists what it
  found. The section under the figure is called Method and is four sentences and the citations.
- The cell and nucleus maps have a switch, "Percent with sites | Above or below the average | Fold vs other proteins", on the Overview card, the
  cell page and the enlarged map. Percent colors each compartment by the share of its proteins that carry at least one
  mark, labelled with the count ("Chromatin 97% · 412 proteins"), with the share among all proteins as a tick in the key.
  With several maps, the median is drawn and each map's value is on hover. With a selection, it shows the share of the
  compartment's proteins in the selection, the whole site's share on hover. Exports and the table carry the active view.
  Sites choose which opens first (`website.cell.default_view`). Where the mark is on 80% or more of the mapped proteins,
  the color range runs from the lowest compartment (rounded down to 5%) to 100%, and the key says it does not start at
  0 (`website.cell.range`: `data` or `full`). The key also gives the share among all reviewed proteins.
  The average view colors each compartment by the effect size (Cohen's h) of its share against the share among all
  mapped proteins and fills it only where q ≤ 0.05 across the compartments shown (hatched otherwise); the cell page adds
  a funnel plot. A compartment is filled only when significant and at least a small effect (|h| ≥ 0.2, `website.cell.min_h`); a significant
  but smaller one is outlined. The sites test each compartment within abundance deciles (`website.cell.abundance`), as the fold view does, with
  Fisher's exact test where a map has none; `website.cell.dispersion` can widen the standard errors by the
  overdispersion across a map's compartments (off in the sites; φ is on hover and the funnel plot draws both limits).
- Where the fold has too few proteins to compare, the label says which side is short and how many proteins carry a
  mark ("too few without one to compare (97% carry one)").
- Header: "All sites" sits on the switcher's row, so the lab block and links stay above the structure drawing. The sticky bar shows the short site name.
- Cell maps: a part where the maps do not agree reads "maps disagree" (was "fewer than N maps").
- Lysine header drawing: SUMOylation is labelled "SUMO", not "Ksu".
- Controls: a badge's click opens its question at the Controls table and no longer also selects the row's class; the
  table shows the fold the tiles show (the odds ratio, interval and q in each cell's tooltip), is drawn with a selection
  on (as the whole dataset's), and its verdicts follow its key (a control on the other side of 1× at q ≤ 0.05 is
  reversed). A badge's tooltip is one sentence (`controls[].when`): "This result disappears when only arginines inside
  disordered regions are compared (1.5× → 0.95×)."
- Overview tiles are calmer: a row shows the name, the mark, the fold and n (and a failed-control badge). The test behind
  it (odds ratio, interval, q; for a protein set, the test within abundance deciles) is in the row's hover text and its
  spoken name, in full. Where that test drives the dots, the tile's subtitle says so once. The tile rows no longer carry
  "Compare with…" or "Proteins" buttons: a row opens its question at that class, and the buttons are on the question's rows.
  The Sections sidebar expands only the Overview's sections; the Network page links its Method beside its lead.
- Overview tiles are one small forest plot each: rows aligned on the tile's log axis (shown once under the rows, with the
  comparison note beneath it), a dot in the direction colors, filled where q ≤ 0.05, the row lightly shaded by direction,
  the fold at the end, and at most 5 rows by default (`website.overview.rows`, a card's `rows`). A click, Enter or tap on a
  row opens a popover: the full name, fold, n, each test in full (odds ratio, interval, q; the test within abundance
  deciles), and the actions "Show these proteins", "Overlap with…" and "Open question". The count column and the
  "Select" cue are gone.
- CI: the lint job fails on a commit message with a "Co-Authored-By: Claude" or "Claude-Session:" line (`tools/check_commit_messages.sh`).

## 0.4.0 (2026-11-13)

> Overview tiles are small forest plots that show the fold.
> A row counts as more or less often at q of 0.05 or less and a fold of at least 1.1.
> Cell maps show the fold in each map.
> The site switcher keeps the open protein.

What changed for readers:

- Each row of an Overview tile shows the fold: the share of the sites in the class over the share of the comparison
  residues in it (for a protein set, its fold enrichment). The test it rests on is beneath it: the odds ratio with its
  95% interval and q (for a set also tested within abundance deciles, that test). The counts are on hover. The odds
  ratio stays on each question's page and in the downloads. Only a fold is labelled "fold".
- A row counts as more or less often when q ≤ 0.05, the fold is at least 1.1× (or at most 1/1.1) and the test points
  the same way. A row the test could not estimate reads "not tested (too few)", not "no difference".
- A protein set tested within abundance deciles is read by that test on its tile. A set of fewer than 30 proteins, or
  one whose every member is modified (its fold at the ceiling, tied with every other such set), stays on its question's
  page but is not ranked on a tile or chosen as a landing finding.
- The maps of the cell show the fold in each map. A part of the cell is colored and ranked only when at least two maps,
  each with at least 20 modified and 20 other proteins in that part, find a difference the same way and none the other
  way. A selection that names its proteins is said to be "not compared" there, not "about as often".
- The landing card's strongest result is chosen the way the site reads its rows; for the cell it is the cell card's own
  reading. The landing intro says which questions compare residues within a protein and which compare proteins.
- Selections: retests of a motif family tested among some residues only (the phosphosite reader and kinase motifs)
  count only the residues of that type, as the site's own rows do; within-protein rows of questions of several tests and
  of questions counted inside regions count the comparison residues of the proteins with both; a selection made with one
  class of a question whose classes exclude each other tests none of them. With every site selected, the browser's
  retests now equal the site's rows on all four sites.
- "How does it differ?" (against the other sites): q is corrected across every question shown, not question by question.
  A selection of whole proteins (a gene list, a set) is shown there as shares, not tested pooled, since sites on one
  protein are not independent. A selection chosen by a feature of the residue (a motif, a class, sites nearby) says that
  its comparison residues were not chosen that way.
- Wording: phosphosite "Is it functional?" is "Reader motifs and functional scores"; the methyllysine ARKS motif is
  labelled R-K-S/T, the rule it applies; the IDR charge and predicted-interface questions say that their row against
  all residues partly restates disorder; the lysine histone question says that a very large fold on a type found on
  few proteins shows where that type has been looked for.

- Protein map: every phosphosite is drawn at first (FUS showed "Phosphosites (0)" while 27 sites were listed); the functional
  score cut (0.5 or more) is an option, and its label says how many of the sites it keeps.
- Site switcher: the protein page that is open goes with you when the other site has that protein; otherwise you land on its
  Overview. The menu's links are real addresses (they open in a new tab).
- Every site's header and sticky bar link back to the landing page; the landing page has a search for a gene or UniProt
  accession that lists the sites with that protein and links to each protein page.
- The gene-list chip no longer shows double commas; Escape closes the Rows menu and returns the focus to its button.
- AlphaFold DB complexes are asked for at once only where the site's tables name a predicted partner, else on request (the
  lookup answers 404 for most proteins); an Ensembl homology request the service refuses reads as "no ortholog".
- The site card's rows are in folds: the site, its questions and its sources open; more questions and other attributes closed.
- The histone question's filter says how many marked proteins are in none of its sets (no entry in the source table).
- Phosphosite protein map: "Color phosphosites by" offers the kinase motif class.
- Phone protein map: more width for the tracks.
- On the way down every page slides the search, selection line and tabs away and keeps one thin bar: the site name, the way home, the
  switcher, a search, the pages (wide screens) and the selection's counts with a filter dot. They return on the way up.
  `website.header.scroll_bar` and `website.header.bar` set it.

- Sources are called "Studies and databases" on the methylarginine, methyllysine and lysine websites (header, card title, filter group, "reported by 2 or more studies or databases"); phosphosite sources are "Databases".
- The cell tile says how many maps its odds ratios rest on (one to five), not always five.
- "Site" for the website is now "website" or "explorer"; "site" means a modification site only.
- Internal words removed from reader text: the data release commit, "read live", file names, the `kinase_motifs:` example chip, CPLM's Exp./Dat. codes.
- TSA-seq and Hi-C are described as the position of the genes of bound RNAs, not of the RNAs.
- Lactylation, not lactoylation. Phosphorylated residues in motifs are written pS, pT and pY. SUMO is written SUMO, not Ksu, which read like Ksucc. "Kacyl" is "Acyl".
- The website menu lists the same names, in the same order, as the landing page.
- US spelling (gray, license, neighborhood, centered).

For the code: `website.reading: {min_maps, min_group, min_set}` (defaults 2, 20, 30); `among_counts.tsv` and
selection.json `among`, `among_others`, `residues` carry a motif family's `among` to the browser; run.json keeps a flags
layer's `among`.

Numbers on the four Overviews that changed (old → new; 0.3.1 against 0.4.0 on the same statistics, PTM_Pipeline
5fadf74). The statistics themselves are unchanged: every value below is the change from the odds ratio to the fold as
the row's number, or a row that is now shown or no longer shown because of the rules above (a set read by its test
within abundance deciles, sets under 30 proteins or at the fold ceiling not ranked, the cell's two-map rule, rows whose
fold and test disagree). "no longer shown" / "now shown" are rows of a tile; the parts are the cell card's lists.

Landing cards, strongest result: methylarginine paraspeckles 2.0× → stress granules (cell map) 1.6×; methyllysine
centrosome 1.8× → actin cortex 1.5×; phosphosites actin cytoskeleton 1.14× → mitochondria 0.85× less often; lysine
chromatin (probability ≥ 0.8) 1.7× (as published) → none (no part of the cell differs in two maps, so the card shows no result).

**Methylarginine**

- Where in the cell: answer "More often in the nucleus overall (2.3×) and the cytoplasm overall (1.3×); most of all in paraspeckles (21×), stress granules (cell map) (3.0×) and P-bodies (2.7×). Less in the organelles and membranes overall (0.41×)." → "More often in the nucleus overall (1.3×) and the cytoplasm overall (1.14×); most of all in stress granules (cell map) (1.6×), nuclear bodies (1.4×) and nuclear speckles (1.3×). Less in the organelles and membranes overall (0.78×).". parts Stress granules (cell map) 3.0× → 1.6×; Nucleus 2.3× → 1.3×; Endosomes and lysosomes 0.47× → 0.60×; Endoplasmic reticulum 0.57× → 0.73×; Nuclear bodies 2.6× → 1.4×; Nucleoplasm 2.1× → 1.18×; Chromatin 1.9× → 1.2×; Nuclear speckles 1.8× → 1.3×; Nucleolus 1.4× → 1.2×; Nuclear envelope 0.78× → n.s.. parts no longer listed: P-bodies (2.7×); Peroxisomes (0.44×). parts now listed: Golgi apparatus (0.75×); Plasma membrane (0.76×).
- Protein classes: no longer shown: Modifying enzymes (1.13×); Cytoskeleton (1.11×). now shown: Immunity and defence (0.15×); Signalling: receptors, ligands and modulators (0.51×).
- Reactome pathways (top level): no longer shown: Circadian clock (1.9×); DNA Replication (1.8×). now shown: Sensory Perception (0.30×); Drug ADME (0.55×).
- Protein subclasses: no longer shown: Hsp70 family chaperone (4.3×); chaperonin (3.9×); translation elongation factor (3.4×); intermediate filament binding protein (3.3×); tubulin (3.0×). now shown: translation factor (2.7×); microtubule binding motor protein (2.7×); RNA processing factor (2.7×); immunoglobulin receptor superfamily (0.11×); peptide hormone (0.15×).
- Roles in condensates: no longer shown: Drivers (1.19×). answer "More often: Drivers (1.19×)." → none.
- Structural context: IDR >30 aa from any domain 2.1× → 1.5×; IDR 11–30 aa from a domain 1.3× → 1.8×; IDR ≤10 aa from a domain 1.19× → 1.7×; Disordered domain 1.12× → 1.4×; Folded domain 0.48× → 0.68×; Ordered, outside domains 0.89× → 0.82×.
- IDR charge: Weakly charged IDR 3.3× → 2.3×; Janus IDR 1.4× → 1.5×; Strong polyampholyte IDR 0.70× → 0.89×. no longer shown: Positively charged IDR (0.31×).
- Nearest domain class: RNA-associated zinc finger 1.9× → 1.3×; DNA-binding 1.5× → 1.3×; RNA helicase 0.49× → 0.88×; Chromatin reader 0.60× → 0.70×. no longer shown: Repeat / superfamily (1.4×).
- Sequence motifs: RGG 19× → 21×; GRG 16× → 18×; RG 6.8× → 5.2×; DR 3.1× → 2.7×; RE 0.36× → 0.38×; RD 0.51× → 0.56×.
- Aromatics within 3: One aromatic residue within ±3 1.07× → 1.09×.
- Aromatics within 3, IDRs: 2 or more aromatic residues within ±3 1.9× → 2.7×; One aromatic residue within ±3 1.4× → 1.6×.
- Aromatics within 5, IDRs: 2 or more aromatic residues within ±5 1.6× → 2.2×; One aromatic residue within ±5 1.3× → 1.4×.
- Disease: no longer shown: ALS / motor neuron / FTD (1.3×); Myopathy / muscle / cardiomyopathy (1.2×); Alzheimer / tau / dementia (1.15×); Parkinsonism (1.14×); Developmental / congenital syndromes (1.11×).
- Protein classes (PANTHER): no longer shown: DNA metabolism protein (1.6×); membrane traffic protein (1.2×). now shown: defense/immunity protein (0.15×); transmembrane signal receptor (0.17×).
- Biomolecular condensates (vs other condensates): no longer shown: DHX9 Stress Granules (2.0×). now shown: Paraspeckle (1.4×).
- Reactome pathways (all levels): no longer shown: Folding of actin by CCT/TriC (3.8×); Cytosolic tRNA aminoacylation (3.5×); Z-decay: degradation of maternal mRNAs by zygotically expressed factors (3.5×); Signal attenuation (3.4×). now shown: L13a-mediated translational silencing of Ceruloplasmin expression (3.1×); SARS-CoV-1 modulates host translation machinery (3.1×); Expression and translocation of olfactory receptors (0.05×); Creation of C4 and C2 activators (0.05×).
- Human Protein Atlas locations: no longer shown: Calyx (1.5×); Primary cilium tip (1.5×); Nuclear speckles (1.2×); Nuclear bodies (1.17×); Cytosol (1.16×). now shown: Mitotic spindle (1.3×); Centriolar satellite (1.3×); Cytokinetic bridge (1.3×); Vesicles (0.73×); Golgi apparatus (0.75×).
- Cell Map compartments: no longer shown: miscellaneous (1.3×); nucleolus (1.2×). now shown: microtubule cytoskeleton (1.14×); ER membrane (0.40×); endosome, lysosome (0.60×).
- Cell Map domains: now shown: centrosome enriched, P-body enriched (1.11×); nuclear outer membrane-ER membrane network (0.59×); mitochondrial outer membrane, peroxisome (0.63×).
- Organelle IP: no longer shown: P-body (1.7×); Nucleus (1.3×). now shown: Lysosome (0.44×); Trans-Golgi (0.47×).
- Chromatin probability: now shown: Chromatin probability 0.2–0.5 (0.78×); Chromatin probability 0.5–0.8 (1.03×).
- Disorder context: In an IDR 2.1× → 1.5×; Ordered 0.51× → 0.63×; Ordered, ≤20 aa from an IDR 0.91× → 0.92×.
- Domain context: Domain-distal 2.1× → 1.3×; In domain 0.51× → 0.74×. no longer shown: Inter-domain linker (1.4×).

**Methyllysine**

- Where in the cell: answer "More often in the nucleus overall (2.0×) and the cytoplasm overall (1.11×); most of all in paraspeckles (2.5×), nuclear speckles (2.0×) and nucleolus (2.0×). Less in the organelles and membranes overall (0.54×)." → "More often in the nucleus overall (1.3×); most of all in actin cortex (1.5×), nuclear speckles (1.5×) and nucleolus (1.4×). Less in the organelles and membranes overall (0.76×).". parts Nucleus 2.0× → 1.3×; Mitochondria 0.58× → 0.73×; Actin cortex 1.7× → 1.5×; Centrosome 1.7× → 1.2×; Endosomes and lysosomes 0.61× → 0.75×; Nuclear speckles 2.0× → 1.5×; Nucleolus 2.0× → 1.4×; Chromatin 1.9× → 1.4×; Nuclear bodies 1.7× → n.s.; Nucleoplasm 1.6× → 1.2×; Nuclear envelope 0.78× → n.s.. parts no longer listed: Peroxisomes (0.53×). parts now listed: Endoplasmic reticulum (0.76×).
- Chromatin probability: now shown: Chromatin probability 0.2–0.5 (0.84×).
- Histones and other proteins, Kme3: no longer shown: Histones (2.2×). answer "More often: Histones (2.2×)." → none.
- Protein classes: now shown: Immunity and defence (0.25×); Signalling: receptors, ligands and modulators (0.68×).
- Protein classes (PANTHER), grouped, Kme1: no longer shown: Scaffolds, adaptors and chaperones (1.3×). now shown: Immunity and defence (0.13×); Signalling: receptors, ligands and modulators (0.60×).
- Protein classes (PANTHER), grouped, Kme2: now shown: Immunity and defence (0.19×); Signalling: receptors, ligands and modulators (0.63×).
- Protein classes (PANTHER), grouped, Kme3: no longer shown: RNA processing and translation (1.5×); Scaffolds, adaptors and chaperones (1.4×). now shown: Immunity and defence (0.23×); Signalling: receptors, ligands and modulators (0.60×); Metabolic enzymes (0.92×).
- Reactome pathways (top level): no longer shown: Cell Cycle (1.7×); Programmed Cell Death (1.7×). now shown: Sensory Perception (0.45×); Metabolism (0.93×).
- Protein subclasses: no longer shown: intermediate filament binding protein (4.6×); actin binding motor protein (3.2×); Hsp70 family chaperone (3.2×); DNA helicase (3.2×); tubulin (3.0×); chaperonin (2.9×). now shown: histone modifying enzyme (2.8×); actin and actin related protein (2.6×); HMG box transcription factor (2.2×); ATP-binding cassette (ABC) transporter (2.2×); immunoglobulin receptor superfamily (0.23×); cytokine (0.31×).
- Disorder context: IDR 1.3× → 1.2×; Ordered, >20 aa from an IDR 0.76× → 0.85×.
- Disorder context, Kme1: IDR 1.3× → 1.2×; Ordered, >20 aa from an IDR 0.74× → 0.84×.
- Disorder context, Kme2: IDR 1.3× → 1.16×; Ordered, >20 aa from an IDR 0.78× → 0.88×.
- Disorder context, Kme3: IDR 1.5× → 1.2×; Ordered, >20 aa from an IDR 0.78× → 0.90×; Ordered, ≤20 aa from an IDR 0.88× → 0.91×.
- Charge of the IDR: Weakly charged IDR 1.5× → 1.4×; Janus IDR 1.4× → 1.3×.
- Structural context: IDR ≤10 aa from a domain 1.3× → 1.9×; IDR >30 aa from any domain 1.3× → 1.13×; IDR 11–30 aa from a domain 1.19× → 1.5×; Disordered domain 1.18× → 1.3×; Folded domain 0.73× → 0.88×.
- Sequence motifs: Ser or Thr at +1 1.3× → 1.2×; Gly at −1 1.2× → 1.3×; Another Lys at −1 or +1 0.73× → 0.77×; Arg at −1 0.74× → 0.80×. now shown: Lys or Arg within ±3 (0.94×).
- Near phosphosites (±10 residues): A phosphosite within ±10 1.3× → 1.4×.
- Near phosphosites (±10 residues), Kme1: A phosphosite within ±10 1.4× → 1.5×.
- Near phosphosites (±10 residues), Kme2: A phosphosite within ±10 1.3× → 1.4×.
- Near phosphosites (±10 residues), Kme3: A phosphosite within ±10 1.4× → 1.3×.
- Near high-score phosphosites (±10 residues): A high-score phosphosite within ±10 1.4× → 2.5×.
- Near high-score phosphosites (±10 residues), Kme1: A high-score phosphosite within ±10 1.5× → 2.8×.
- Near methylarginines (±10 residues): A methylarginine within ±10 1.5× → 2.6×.
- Protein complexes: no longer shown: Neural progenitor-specific SWI/SNF ATP-dependent chromatin remodeling complex, ARID1A-SMARCA2 variant (+3 similar) (3.9×); Neural progenitor-specific SWI/SNF ATP-dependent chromatin remodeling complex, ARID1A-SMARCA4 variant (+3 similar) (3.9×); Polycomb repressive complex 2.1, EZH1-RBBP7-PCL2-PALI1 variant (3.9×); Polycomb repressive complex 2.1,EZH2-RBBP7-PCL2-PALI1 variant (3.9×); Polycomb repressive complex 2.1,EZH2-RBBP7-PCL3-PALI1 variant (3.9×); Polycomb repressive complex 2.1, EZH1-RBBP7-PCL3-PALI1 variant (3.9×); Neuron-specific SWI/SNF ATP-dependent chromatin remodeling complex, ARID1A-SMARCA2 variant (+3 similar) (3.5×). answer "More often: Neural progenitor-specific SWI/SNF ATP-dependent chromatin remodeling complex, ARID1A-SMARCA2 variant (+3 similar) (3.9×), Neural progenitor-specific SWI/SNF ATP-dependent chromatin remodeling complex, ARID1A-SMARCA4 variant (+3 similar) (3.9×)." → none.
- Disease: no longer shown: Parkinsonism (1.11×); Immune / inflammatory (1.07×). now shown: Cancer / neoplasia (1.05×).
- Protein classes (PANTHER): no longer shown: RNA metabolism protein (1.5×); translational protein (1.5×). now shown: defense/immunity protein (0.25×); intercellular signal molecule (0.43×).
- Reactome pathways (all levels): no longer shown: Attenuation phase (3.7×); ALK mutants bind TKIs (3.5×); Attachment of bacteria to epithelial cells (3.5×); Biofilm formation (3.5×); Formation of the embryonic stem cell BAF (esBAF) complex (3.5×); Formation of the polybromo-BAF (pBAF) complex (3.4×); Replacement of protamines by nucleosomes in the male pronucleus (3.3×). now shown: ERCC6 (CSB) and EHMT2 (G9a) positively regulate rRNA expression (3.3×); MET activates PTK2 signaling (3.3×); RNA Polymerase I Promoter Opening (3.2×); ChAHP complex assembly (3.2×); Regulation of endogenous retroelements by Piwi-interacting RNAs (piRNAs) (3.1×); Expression and translocation of olfactory receptors (0.14×); Olfactory Signaling Pathway (0.16×).
- Human Protein Atlas locations: no longer shown: Mitotic spindle (1.4×); Basal body (1.4×). now shown: Vesicles (0.80×); Mitochondria (0.84×).
- Human Cell Map compartments: no longer shown: cytoplasmic ribonucleoprotein granule (1.2×); chromatin (1.2×). now shown: mitochondrial inner membrane, mitochondrial intermembrane space (0.46×); ER membrane (0.55×).
- Human Cell Map domains: now shown: mitochondrial outer membrane, peroxisome (0.59×); nuclear outer membrane-ER membrane network (0.62×).
- Organelle IP: no longer shown: Translation (1.4×); Stress granules (cell map) (1.3×). now shown: Lysosome (0.41×); ERGIC (0.55×).
- Biomolecular condensates (vs other condensates): no longer shown: Leucocyte nuclear body (1.9×); IMP1 RNP granule (1.8×); PML body (1.19×).
- Domain context: Domain-distal 1.2× → 1.06×; Outside, ≤20 aa from a domain 1.13× → 1.2×; In domain 0.77× → 0.92×. no longer shown: Inter-domain linker (1.2×).

**Phosphosites**

- Where in the cell: answer "More often in the nucleus overall (2.5×) and the cytoplasm overall (1.9×); most of all in stress granules (cell map) (8.6×), nuclear bodies (3.4×) and chromatin (2.8×). Less in the organelles and membranes overall (0.31×)." → "No region differs from other proteins of similar abundance in at least 2 maps.". parts Stress granules (cell map) 8.6× → n.s.; Mitochondria 0.23× → 0.85×; Endoplasmic reticulum 0.45× → 0.87×; Nuclear bodies 3.4× → n.s.; Chromatin 2.8× → n.s.; Nuclear speckles 2.5× → n.s.; Nucleoplasm 2.1× → n.s.. parts no longer listed: Nucleus (2.5×); Centrosome (2.1×); Plasma membrane (2.0×). parts now listed: Endosomes and lysosomes (0.86×); P-bodies (n.s.); Golgi apparatus (n.s.).
- Chromatin probability: now shown: Chromatin probability 0.2–0.5 (0.97×).
- Protein classes: no longer shown: Protein-modifying enzymes (1.13×); Cytoskeleton, adhesion and matrix (1.09×). now shown: Immunity and defence (0.49×); Signalling: receptors, ligands and modulators (0.81×); Metabolic enzymes (0.98×).
- Reactome pathways (top level): no longer shown: Cell Cycle (1.4×); Programmed Cell Death (1.4×). now shown: Sensory Perception (0.40×); Drug ADME (0.80×).
- Protein subclasses: no longer shown: non-receptor tyrosine protein kinase (1.7×); Hsp70 family chaperone (1.7×); intermediate filament binding protein (1.7×); damaged DNA-binding protein (1.6×); SNARE protein (1.6×); mutase (1.5×); actin binding motor protein (1.5×). now shown: non-receptor serine/threonine protein kinase (1.5×); histone modifying enzyme (1.5×); C4 zinc finger nuclear receptor (1.5×); guanyl-nucleotide exchange factor (1.5×); RNA splicing factor (1.5×); immunoglobulin (0.16×); cytokine (0.16×).
- Disorder context: IDR 4.8× → 2.4×; Ordered, >20 aa from an IDR 0.20× → 0.32×; Ordered, ≤20 aa from an IDR 0.72× → 0.81×.
- Charge of the IDR: Janus IDR 2.9× → 3.1×; Strong polyampholyte IDR 2.8× → 3.6×; Weakly charged IDR 2.7× → 2.1×; Negatively charged IDR 2.1× → 2.5×.
- Structural context: IDR >30 aa from any domain 3.5× → 2.4×; IDR 11–30 aa from a domain 2.8× → 3.0×; IDR ≤10 aa from a domain 2.1× → 2.5×; Folded domain 0.20× → 0.37×; Ordered, outside domains 0.58× → 0.63×.
- Nearest domain class: Chromatin reader 1.2× → 1.6×; Catalytic enzyme domain 1.11× → 1.05×; Chromatin catalytic / remodeler 0.55× → 0.92×; Protein-protein repeat / scaffold 0.69× → 0.79×. now shown: RNA helicase (0.98×).
- Kinase motif classes: S/T-P (proline-directed) 6.0× → 4.0×; R-x-x-S/T (basic at -3) 2.2× → 2.0×.
- Reader motifs: Polo-box (S-Sph/Tph-P) 6.1× → 4.7×; 14-3-3 mode 1 (R-S-x-Sph-x-P) 5.6× → 6.4×; 14-3-3, relaxed (R-x-x-Sph-x-P) 3.9× → 3.5×; SH2 PI3K (Yph-M/V-x-M) 2.3× → 2.7×; beta-TrCP phosphodegron (D-Sph-G-x-x-Sph) 1.9× → 2.1×; BRCT (Sph-x-x-F) 0.67× → 0.63×.
- Near methylarginines (±10 residues): A methylarginine within ±10 1.5× → 3.0×.
- Near methyllysines (±10 residues): A methyllysine within ±10 1.3× → 2.4×.
- Shared arginine: R-x-x-S/T, the Arg methylated 2.6× → 5.3×; R-x-S/T, the Arg methylated 2.2× → 4.3×.
- Interfaces in PDB structures: Any interface 1.2× → 1.5×; Protein interface 1.2× → 1.5×; Any interface, ordered regions 1.2× → 1.5×; Protein interface, ordered regions 1.2× → 1.5×; Any interface, in domains 1.19× → 1.3×; Protein interface, in domains 1.17× → 1.3×.
- Predicted interfaces: pDockQ ≥ 0.23 0.47× → 0.66×; pDockQ ≥ 0.5 0.50× → 0.67×; pDockQ ≥ 0.23, ordered regions 0.64× → 0.96×; pDockQ ≥ 0.5, ordered regions 0.68× → 0.97×. no longer shown: pDockQ ≥ 0.5, disordered regions (0.71×); pDockQ ≥ 0.23, disordered regions (0.81×).
- IntAct binding regions and mutations: IntAct binding region 3.3× → 3.7×; Mutation changes an interaction 2.0× → 1.3×; Binding region, disordered residues 1.5× → 2.1×.
- Protein classes (PANTHER): no longer shown: translational protein (1.4×); chaperone (1.3×); membrane traffic protein (1.2×). now shown: protein-binding activity modulator (1.2×); intercellular signal molecule (0.47×); defense/immunity protein (0.49×).
- Reactome pathways (all levels): no longer shown: RHOC GTPase cycle (1.5×); SUMOylation of chromatin organization proteins (1.5×); SUMOylation of RNA binding proteins (1.5×); SUMOylation of DNA replication proteins (1.5×); Signaling by moderate kinase activity BRAF mutants (1.5×); Signaling by RAS mutants (1.5×); Paradoxical activation of RAF signaling by kinase inactive BRAF (1.5×). now shown: RAC2 GTPase cycle (1.4×); SUMO E3 ligases SUMOylate target proteins (1.4×); Transport of Mature Transcript to Cytoplasm (1.4×); Nuclear Envelope (NE) Reassembly (1.4×); RHOA GTPase cycle (1.4×); Beta defensins (0.12×); Expression and translocation of olfactory receptors (0.13×).
- Human Protein Atlas locations: no longer shown: Nucleoli rim (1.14×); Nucleoplasm (1.05×). now shown: Principal piece (0.86×); Vesicles (0.90×); Mitochondria (0.93×); Nuclear bodies (1.06×).
- Human Cell Map compartments: no longer shown: microtubule cytoskeleton (1.08×); plasma membrane (1.06×); actin cytoskeleton, cytosol (1.06×); nucleolus (1.06×). now shown: mitochondrial inner membrane, mitochondrial intermembrane space (0.74×); ER lumen (0.77×); ER membrane (0.82×); mitochondrial matrix (0.85×).
- Human Cell Map domains: no longer shown: microtubule cytoskeleton (1.09×); paraspeckles (1.09×); cytoplasmic ribonucleoprotein granule (1.08×). now shown: ER lumen (0.77×); mitochondrial inner membrane, mitochondrial intermembrane space, mitochondrial matrix (0.82×); nuclear outer membrane-ER membrane network (0.93×).
- Organelle IP: no longer shown: Proteasome (1.13×); Translation (1.10×). now shown: Mitochondrion (0.80×); Lysosome (0.82×).
- Biomolecular condensates (vs other condensates): now shown: Centrosome (1.00×).
- Domain context: Domain-distal 2.4× → 1.5×; Inter-domain linker 2.0× → 1.4×; Outside, ≤20 aa from a domain 1.5× → 1.3×; In domain 0.27× → 0.49×.

**Lysine**

- Where in the cell: answer "More often in the nucleus overall (2.9×) and the cytoplasm overall (1.4×); most of all in chromatin (13×), nucleoplasm (2.1×) and nuclear bodies (1.6×). Less in the organelles and membranes overall (0.41×)." → "No region differs from other proteins of similar abundance in at least 2 maps.". parts Nucleus 2.9× → n.s.; Plasma membrane 0.57× → n.s.; Chromatin 13× → n.s.; Nucleoplasm 2.1× → n.s.; Nuclear bodies 1.6× → n.s.; Nucleolus 1.5× → n.s.. parts no longer listed: Endoplasmic reticulum (n.s.); Stress granules (cell map) (n.s.). parts now listed: Golgi apparatus (n.s.); Mitochondria (n.s.).
- Chromatin probability: now shown: Chromatin probability 0.2–0.5 (0.97×).
- Acetylated and ubiquitinated lysines: Also reported ubiquitinated 4.7× → 3.0×.
- Acetylated and SUMOylated lysines: Also reported SUMOylated 3.0× → 2.8×.
- Ubiquitinated and SUMOylated lysines: Also reported SUMOylated 4.7× → 3.9×.
- Acetylated and methylated lysines: Also reported methylated 1.8× → 2.8×.
- Ubiquitinated and methylated lysines: Also reported methylated 1.8× → 2.2×.
- SUMOylated and methylated lysines: Also reported methylated 1.7× → 1.9×.
- Histones and other proteins: no longer shown: Histones (1.3×). answer "More often: Histones (1.3×)." → none.
- Protein classes: no longer shown: Metabolic enzymes (1.16×). now shown: Immunity and defence (0.39×); Signalling: receptors, ligands and modulators (0.67×); Cytoskeleton, adhesion and matrix (0.94×).
- Reactome pathways (top level): no longer shown: DNA Replication (1.4×); Cell Cycle (1.3×). now shown: Sensory Perception (0.34×); Neuronal System (0.85×).
- Protein subclasses: no longer shown: aminoacyl-tRNA synthetase (1.6×); exoribonuclease (1.6×); DNA helicase (1.6×); damaged DNA-binding protein (1.6×); DNA-directed DNA polymerase (1.6×); translation elongation factor (1.6×); mutase (1.6×). now shown: RNA splicing factor (1.5×); ribosomal protein (1.5×); RNA methyltransferase (1.5×); RNA helicase (1.5×); translation factor (1.5×); immunoglobulin (0.10×); antimicrobial response protein (0.21×).
- Disorder context: Ordered, ≤20 aa from an IDR 1.3× → 1.18×; IDR 0.77× → 0.85×; Ordered, >20 aa from an IDR 0.94× → 0.99×.
- Charge of the IDR: Positively charged IDR 0.20× → 0.68×; Negatively charged IDR 0.46× → 0.77×; Strong polyampholyte IDR 0.56× → 0.79×; Janus IDR 0.91× → 0.83×.
- Structural context: Ordered, outside domains 1.3× → 1.11×; IDR >30 aa from any domain 0.75× → 0.78×; Disordered domain 0.91× → 0.99×. no longer shown: IDR ≤10 aa from a domain (0.91×); IDR 11–30 aa from a domain (0.91×); Folded domain (0.94×).
- Nearest domain class: Chromatin catalytic / remodeler 1.3× → 1.6×; DNA-binding 1.19× → 1.2×; Catalytic enzyme domain 1.11× → 1.13×. no longer shown: Repeat / superfamily (1.11×); Chromatin reader (0.85×).
- Sequence motifs: ψ-K-x-D/E 2.3× → 1.9×; Asp or Glu within ±3 1.4× → 1.11×; Arg at −1 0.53× → 0.63×; Another Lys at −1 or +1 0.55× → 0.70×. no longer shown: Ser or Thr at +1 (1.03×). now shown: Lys or Arg within ±3 (0.93×).
- Near methylarginines (±10 residues): A methylarginine within ±10 1.3× → 3.0×.
- Near methyllysines (±10 residues): A methyllysine within ±10 1.14× → 1.6×.
- Near phosphosites (±10 residues): A phosphosite within ±10 1.3× → 1.7×.
- Near high-score phosphosites (±10 residues): A high-score phosphosite within ±10 1.4× → 2.5×.
- Predicted interfaces: pDockQ ≥ 0.5 1.07× → 1.3×; pDockQ ≥ 0.23 1.06× → 1.4×.
- IntAct binding regions and mutations: no longer shown: IntAct binding region (0.89×). answer "Less often: IntAct binding region (0.89×)." → none.
- RNA and DNA interfaces in PDB structures: no longer shown: RNA interface (0.70×); RNA interface, ordered regions (0.75×); DNA interface, ordered regions (0.79×); DNA interface (0.80×). answer "Less often: RNA interface (0.70×)." → none.
- Disease: no longer shown: ALS / motor neuron / FTD (1.10×); Myopathy / muscle / cardiomyopathy (1.10×); Parkinsonism (1.06×); Developmental / congenital syndromes (1.05×); Alzheimer / tau / dementia (1.04×); Cancer / neoplasia (1.03×).
- Protein classes (PANTHER): no longer shown: cytoskeletal protein (1.2×); gene-specific transcriptional regulator (1.2×). now shown: defense/immunity protein (0.39×); transmembrane signal receptor (0.39×).
- Reactome pathways (all levels): no longer shown: mRNA Splicing (1.4×); mRNA Splicing - Major Pathway (1.4×); mRNA Polyadenylation (1.4×); HATs acetylate histones (1.4×); Nucleotide Excision Repair (1.4×); Regulation of PLK1 Activity at G2/M Transition (1.4×); CLEC7A (Dectin-1) signaling (1.4×). now shown: mRNA 3'-end processing (1.4×); Processing of Capped Intron-Containing Pre-mRNA (1.4×); G2/M Checkpoints (1.4×); Late Phase of HIV Life Cycle (1.4×); HCMV Infection (1.4×); Expression and translocation of olfactory receptors (0.09×); Olfactory Signaling Pathway (0.11×).
- Human Protein Atlas locations: no longer shown: Peroxisomes (1.3×); Mitochondria (1.09×); Primary cilium (1.09×). now shown: Plasma membrane (0.86×); Vesicles (0.89×); Golgi apparatus (0.91×).
- Human Cell Map compartments: no longer shown: nuclear body (1.03×). now shown: cell junction (0.94×).
- Human Cell Map domains: now shown: endosome, lysosome (0.96×); cell junction, plasma membrane (0.98×).
- Organelle IP: no longer shown: Nucleolus (1.04×); Stress granules (cell map) (1.03×). now shown: Recycling endosome (0.93×); Plasma membrane (0.97×); Mitochondrion (0.99×).
- Biomolecular condensates (vs other condensates): no longer shown: P-body (1.04×); Stress granule (1.04×); Nucleolus (1.03×). now shown: Presynaptic clusters and postsynaptic densities (0.99×).
- Domain context: Outside, ≤20 aa from a domain 1.14× → 1.19×; Domain-distal 0.92× → 0.88×. no longer shown: Inter-domain linker (1.16×); In domain (0.92×).

## 0.3.1 (2026-11-13)

> All sites read PTM_Pipeline v1.5.0 with two more SUMO and ubiquitin studies.
> The lysine site adds those studies to its Databases filter.
> The Overview opens with its question, color key and test switch.
> The Methods page lists the 200 sources with the most sites, so it no longer crashes the browser.

What changed for readers:

- All sites read PTM_Pipeline v1.5.0 at commit 5fadf74, whose SUMOylation and ubiquitination tables add two proteome-wide
  mass-spectrometry studies as sources of their own: Hendriks et al. 2017 (SUMO-2 sites in HeLa and U2OS cells; 48,593
  SUMOylation rows instead of 39,633) and Akimov et al. 2018 (UbiSite, Hep2 and Jurkat cells; 125,771 ubiquitination rows
  instead of 123,932). The "near SUMOylation" and "near ubiquitination" questions of the methylarginine, methyllysine and
  phosphosite sites change with them; their citations name both studies.
- Lysine site: Hendriks 2017 and Akimov 2018 are in the Databases filter, with their cell lines (filters) and localization
  probabilities (on the site card), so SUMO or ubiquitin sites can be seen without CPLM 4.0. The same-lysine pairs are
  also asked with the SUMOylation sites of Hendriks 2017 and the ubiquitination sites of Akimov 2018 alone, shown as a
  second line under each pair's tile. The header counts sources, five now.
- The line under a pair tile reads like the tile itself: "Among lysines with another modification: 2.5×, q 1.8e-261".
- The Overview opens with its question, color key and test switch, then the sections in the sidebar's order; on the lysine
  site the same-lysine pairs follow the cell directly. The lysine Overview shows each question once, for all types
  together; the per-type versions (chromatin, histones, protein classes, disorder and the rest) stay on each question's page,
  which links to them, in All tests and in the downloads.
- An address with a leading slash, such as `#/protein/P68431` or `#/protein/H3C1`, opens the protein page.
- The Methods page lists the 200 sources that report the most sites (the lysine site's PubMed IDs drew a page of about
  200,000 elements, which crashed the browser); every one stays in the Sites download. The lysine site's selection data
  is 119 MB instead of about 200 MB, so pages that test a selection need less memory.

For the code: an Overview card's `beside` may be a list of lines; a question's page links to the other questions of its
`family`; `tools/audit/links.js --budget MINUTES` stops starting pages after that time and lists the rest, `--verbose`
prints each break as found, and a SIGTERM writes the report so far; the tests workflow's link audit sets workers and a
budget per site (two workers for the lysine site); in the selection data a question that counts some marks only
(`only_in`, `marks_where`) has one table for all its classes (`by_test[id].all`, `outside: unclassed`).

## 0.3.0 (2026-11-12)

> A fourth explorer: lysine acetylation, other acylations, ubiquitination and SUMOylation.
> Pairs of modifications on the same lysine come right after the cell maps.
> The protein map opens with a lane for every modification.
> The cell and nucleus maps name every compartment.

What changed for readers:

- A fourth site, the Lysine Modification Explorer: human lysine acetylation, other acylations (crotonylation,
  2-hydroxyisobutyrylation, succinylation, malonylation and others), ubiquitination and SUMOylation sites from UniProt,
  iPTMnet and CPLM 4.0, each lysine compared with the other lysines of its protein, for all types and for each type with
  at least 200 lysines. It is on the landing page and in the site menu of every site.
- On the lysine site's Overview, the "same lysine, different modifications" pairs (acetylation and ubiquitination,
  acetylation and SUMOylation, ubiquitination and SUMOylation, and each with methylation) come right after the cell maps.
  Each pair is also tested among lysines with another modification only (a type other than the two compared, methylation
  included), still within each protein, because mass spectrometry finds some lysines far more often than others; the
  result is shown beside the pair's own and is in the statistics download.
- All sites read PTM_Pipeline v1.5.0 at commit e1852ba. The "near acetylation" and "near other acylation" questions of
  the methylarginine, methyllysine and phosphosite sites change with its rebuilt tables (CPLM 4.0 is not included; see
  the first entry above).
- The protein map opens with an "All modifications" block: a thin lane for each modification with its short name (Kme,
  Rme, Sph/Tph/Yph, Kac, Kub, Ksu, ...); on the lysine site each lysine modification has its own lane. The grey UniProt row
  of other modifications starts off.
- The cell and nucleus maps on a protein page name every compartment: found here, not found here, or not tested. The
  line under them reads "Found in".
- Table cells break at spaces, never inside a word. Reader-facing wording is plainer throughout.

For the code: `only_in: {marks: [ids]}` counts only the residues some marks are reported on (`site` for the site's own
marks, a context mark or a part of the marks); a residue question's `background` names its rows' background; an Overview
card's `beside: {analysis, label}` shows another question's result on the tile; `combined_marks.split` gives the site's
own marks a lane for each value of an attribute; `marks.add[].set` and `marks.parts` make one marks table of several
kinds. The Pages workflow builds each site in its own job and then assembles them; the tests workflow runs lint, tests
and the link audit of each site side by side.

## 0.2.0 (2026-11-11)

> Methyllysine and phosphosite explorers read PTM_Pipeline v1.5.0.
> Statistic rows say "each protein analyzed separately".
> Protein map labels wrap instead of ending in "...".

What changed for readers of the three sites (methylarginine, methyllysine, phosphosites):

- The methyllysine and phosphosite sites read PTM_Pipeline v1.5.0 at commit bdb5b86.
- Each statistic row on the methyllysine and phosphosite sites says "each protein analyzed separately" and "with each
  abundance decile analyzed separately" instead of "a stratum". The methylarginine site keeps the v1.4.3 wording.
- Protein map row labels that do not fit wrap onto two lines instead of ending in "…", on the page and in exports.
- The citation and licence notes state only the source, the citation, the DOI and the licence of each input.

For the code: the export audits (text overlap, legends) run in `tests.yml`, one job per site, so a Pages deploy no
longer waits for them. A mark profile can set `words.within_protein`.
