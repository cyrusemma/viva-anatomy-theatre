const S = `
<h1>Sources and limits</h1>
<p>Viva is an educational site. It is not a medical device and it is not advice about any patient. It cannot replace a textbook, a cadaver, a supervisor or your local protocols.</p>
<h2>What is real here, and what is drawn</h2>
<ul>
<li>The anatomy comes from published open models: MRI-based and hand-corrected human anatomy, and a heart segmented from the Visible Human data set. Shapes and positions are those of one body. Yours, and your patient’s, will vary.</li>
<li>Colours, surfaces and wetness are computed. The beating of the heart is a mathematical squeeze applied to a still model, so valve leaflets do not open and close as they do in life.</li>
<li>Instruments, incisions, drapes, sutures, the appendix as it is delivered, and the blood clot were modelled for this site.</li>
<li>Pressure, volume and ECG curves are schematic, drawn from typical resting values. The coloured territories of the coronary arteries are approximate.</li>
<li>Operations are shortened and tidied. There is much less blood than in life, and surgeons differ in how they do many of the steps.</li>
</ul>
<h2>Anatomical models</h2>
<ul>
<li><a href="https://www.z-anatomy.com" rel="noopener">Z-Anatomy</a> by Gauthier Kervyn and contributors, CC BY-SA 4.0. Derived from BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan. Meshes were simplified, recoloured and split for this site.</li>
<li><a href="https://humanatlas.io" rel="noopener">HuBMAP Human Reference Atlas</a> 3D reference organs, built from the Visible Human Project of the US National Library of Medicine: the sectioned heart and the kidneys, <a href="https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html" rel="noopener">CC BY 4.0</a>. In the heart we renamed one vessel, labelled as a diagonal branch, as the circumflex artery, because of where it runs.</li>
<li>The adapted anatomy data in this site is shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a>.</li>
<li>Notes on structures are extracts from Wikipedia, collected by Z-Anatomy, CC BY-SA 3.0. Some come from the 1918 edition of Gray’s Anatomy and use older terms.</li>
<li>Theatre lighting: “Surgery” panorama from <a href="https://polyhaven.com" rel="noopener">Poly Haven</a>, CC0.</li>
<li>Rendered with <a href="https://threejs.org" rel="noopener">three.js</a>, MIT licence.</li>
</ul>
<h2>Photographs</h2>
<ul>
<li><a href="https://commons.wikimedia.org/wiki/File:EpiduralHematoma.jpg" rel="noopener">CT of an extradural haematoma</a> by James Heilman, MD, <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a>. Recompressed, not otherwise changed.</li>
<li><a href="https://commons.wikimedia.org/wiki/File:Appendix_vermiformis.jpg" rel="noopener">The vermiform appendix</a> by Hic et nunc, public domain.</li>
</ul>
<h2>Clinical reading</h2>
<ul>
<li><a href="https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4680217/" rel="noopener">Coronary artery bypass grafting: technique</a>, and <a href="https://www.merckmanuals.com/professional/cardiovascular-disorders/cardiovascular-tests-and-procedures/coronary-artery-bypass-grafting-cabg" rel="noopener">MSD Manual on bypass surgery</a></li>
<li><a href="https://en.wikipedia.org/wiki/Coronary_artery_bypass_surgery" rel="noopener">Coronary artery bypass surgery</a> and <a href="https://en.wikipedia.org/wiki/Epidural_hematoma" rel="noopener">Epidural hematoma</a> on Wikipedia, for the rates quoted</li>
<li><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5850589" rel="noopener">Anticoagulation during cardiopulmonary bypass</a>: clotting time targets</li>
<li><a href="https://www.ncbi.nlm.nih.gov/books/NBK580514/" rel="noopener">StatPearls on appendicectomy</a></li>
<li><a href="https://pubmed.ncbi.nlm.nih.gov/16710967/" rel="noopener">Bullock and colleagues, 2006: guidelines for surgery of acute epidural haematomas</a></li>
<li><a href="https://www.ncbi.nlm.nih.gov/books/NBK526089/" rel="noopener">StatPearls on cardiac physiology</a></li>
</ul>
<p>Doses, thresholds and rates here are for learning the principles. Check them against current guidance before relying on them. If you teach and find a mistake, treat the textbook as right and this page as wrong.</p>`;
export const sources = el => { el.innerHTML = S; };
