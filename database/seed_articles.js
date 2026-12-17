require('dotenv').config();
const { pool, query } = require('./db');
const slugify = require('slugify');

async function seedRichContent() {
  console.log('🏎️ Seeding rich Motor Times automotive content...');

  // 1. Authors
  const superAdmin = await query(`SELECT id FROM users WHERE role = 'super_admin' LIMIT 1`);
  const adminId = superAdmin.rows.length ? superAdmin.rows[0].id : null;

  const authorsData = [
    {
      name: 'Alex Rivera',
      slug: 'alex-rivera',
      email: 'alex.rivera@motortimes.com',
      bio: 'Senior Automotive Editor & Chief Track Tester. Former Formula Ford competitor with 15+ years evaluating the world\'s fastest supercars and performance machines.',
      profile_image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      twitter: 'https://x.com/motortimes',
      instagram: 'https://instagram.com/motortimes',
    },
    {
      name: 'Elena Vance',
      slug: 'elena-vance',
      email: 'elena.vance@motortimes.com',
      bio: 'Future Mobility & EV Lead. Specializing in next-gen solid-state batteries, autonomous driving software architecture, and zero-emission hypercars.',
      profile_image: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=400&q=80',
      twitter: 'https://x.com/motortimes',
      instagram: 'https://instagram.com/motortimes',
    },
    {
      name: 'Marcus Sterling',
      slug: 'marcus-sterling',
      email: 'marcus.sterling@motortimes.com',
      bio: 'Motorcycle Editor and endurance rally enthusiast. Passionate about superbikes, adventure tourers, scramblers, and the raw thrill of two wheels.',
      profile_image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
      twitter: 'https://x.com/motortimes',
      instagram: 'https://instagram.com/motortimes',
    },
    {
      name: 'Liam Campbell',
      slug: 'liam-campbell',
      email: 'liam.campbell@motortimes.com',
      bio: 'Motorsport Correspondent covering Formula 1, WEC, 24 Hours of Le Mans, and World Rally Championship with paddock insider access.',
      profile_image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
      twitter: 'https://x.com/motortimes',
      instagram: 'https://instagram.com/motortimes',
    }
  ];

  const authorMap = {};
  for (const a of authorsData) {
    const res = await query(`
      INSERT INTO authors (user_id, name, slug, email, bio, profile_image, twitter, instagram, is_active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
      ON CONFLICT (slug) DO UPDATE SET bio = EXCLUDED.bio, profile_image = EXCLUDED.profile_image
      RETURNING id, slug
    `, [adminId, a.name, a.slug, a.email, a.bio, a.profile_image, a.twitter, a.instagram]);
    authorMap[a.slug] = res.rows[0].id;
  }

  // Also get existing editorial author
  const defaultAuthor = await query(`SELECT id FROM authors WHERE slug = 'motor-times-editorial' LIMIT 1`);
  if (defaultAuthor.rows.length) {
    authorMap['editorial'] = defaultAuthor.rows[0].id;
  } else {
    authorMap['editorial'] = Object.values(authorMap)[0];
  }

  // 2. Tags
  const tagsList = [
    'Supercars', 'Hypercars', 'Electric Vehicles', 'Track Test', 'Formula 1',
    'MotoGP', 'Battery Tech', 'Luxury SUVs', 'Sportbikes', 'Off-Road',
    'Autonomous', 'Aerodynamics', 'Concept Cars', 'Le Mans', 'Comparison'
  ];
  const tagMap = {};
  for (const t of tagsList) {
    const slug = slugify(t, { lower: true, strict: true });
    const res = await query(`
      INSERT INTO tags (name, slug) VALUES ($1, $2)
      ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
      RETURNING id, slug
    `, [t, slug]);
    tagMap[slug] = res.rows[0].id;
  }

  // 3. Category Map
  const catRows = await query(`SELECT id, slug FROM categories`);
  const catMap = {};
  catRows.rows.forEach(r => { catMap[r.slug] = r.id; });

  // 4. Articles Data
  const articles = [
    {
      title: '2027 Porsche 911 GT3 RS Unleashed: Active Aerodynamics and 9,200 RPM of Pure Symphony',
      subtitle: 'Weissach engineers have pushed atmospheric performance to its absolute limit with ground-effect aero and radical telemetry.',
      slug: '2027-porsche-911-gt3-rs-unleashed-active-aerodynamics',
      cat: 'cars',
      author: 'alex-rivera',
      reading_time: 7,
      views: 48920,
      is_featured: true,
      is_trending: true,
      is_breaking: true,
      featured_image: 'https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Porsche 911 GT3 RS track test',
      featured_image_caption: 'The 2027 GT3 RS undergoing high-downforce testing at the Nürburgring Nordschleife.',
      tags: ['supercars', 'track-test', 'aerodynamics'],
      excerpt: 'Weissach delivers another motorsport-derived masterpiece. With dual active wing planes generating 860 kg of downforce at 285 km/h, the new GT3 RS redefines cornering velocity.',
      content: `
        <p class="lead">There is no substitute for precision. In an era increasingly dominated by multi-motor electric dragsters, Porsche's GT department in Weissach remains unyielding in its quest for visceral, naturally aspirated track perfection.</p>
        <h2>Aero That Breathes With the Track</h2>
        <p>The headline achievement of the 2027 911 GT3 RS is its revolutionary continuously variable active aerodynamic architecture. Rather than relying on static carbon wings, the rear wing utilizes dual hydraulic actuators linked to real-time steering angle, lateral G-sensors, and brake pressure sensors. In heavy braking zones, the wing snaps into an airbrake position in just 0.18 seconds, stabilizing the rear axle and trimming braking distances from 200 km/h by over four meters.</p>
        <blockquote>"Our goal wasn't just to add downforce; it was to eliminate drag penalties on the straights while giving the driver unflinching confidence at the apex." &mdash; Andreas Preuninger, Director GT Model Line</blockquote>
        <h2>Powertrain: 4.0 Liters of Unfiltered Emotion</h2>
        <p>Behind the cockpit sits the revered 4.0-liter flat-six boxer engine, now revving to an intoxicating 9,200 RPM. With rigid valve drive, individual throttle bodies, and lightweight titanium connecting rods, the motor produces 535 horsepower without a single turbocharger in sight. Coupled to a bespoke seven-speed PDK gearbox with ultra-short final drive ratios, 0-100 km/h is demolished in 3.1 seconds.</p>
        <h3>Chassis Telemetry and In-Cabin Tuning</h3>
        <p>For the first time on a road-legal production car, the driver can adjust rebound and compression damping independently for both the front and rear axles via four rotary dials mounted directly on the steering wheel. Furthermore, the electronic rear differential lock (PTV+) can be calibrated on the fly to induce sharper turn-in or maximum traction exiting hairpins.</p>
      `
    },
    {
      title: 'Rimac Nevera R Breaks 0-400-0 km/h World Record in Staggering 26.8 Seconds',
      subtitle: '2,107 horsepower, next-gen 108 kWh battery chemistry, and torque-vectoring mathematics conquer the hypercar landscape.',
      slug: 'rimac-nevera-r-world-record-hypercar',
      cat: 'electric-vehicles',
      author: 'elena-vance',
      reading_time: 6,
      views: 39450,
      is_featured: true,
      is_trending: true,
      is_breaking: true,
      featured_image: 'https://images.unsplash.com/photo-1544829099-b9a0c07fad1a?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Rimac Nevera R electric hypercar',
      featured_image_caption: 'Mate Rimac with the Nevera R at the Automotive Testing Papenburg facility in Germany.',
      tags: ['hypercars', 'electric-vehicles', 'battery-tech'],
      excerpt: 'Mate Rimac\'s team has rewritten physics once again. With enhanced carbon-ceramic Evo matrix brakes and 2,107 hp, the Nevera R shatters all existing hypercar velocity milestones.',
      content: `
        <p class="lead">Speed has entered an unprecedented chapter. Just when the automotive world believed the original Nevera had reached the pinnacle of electric performance, the engineering team in Sveta Nedelja unleashed the 'R'.</p>
        <h2>Next-Generation Power Architecture</h2>
        <p>Equipped with four bespoke surface-mounted permanent-magnet electric motors, each driving a wheel individually, the Nevera R puts out an astronomical 2,107 horsepower and 2,360 Nm of torque. But power is futile without thermal stamina; the new battery pack utilizes immersion-cooled cylindrical cells capable of discharging 1.4 megawatts of sustained current without voltage sagging.</p>
        <h2>The 0-400-0 Benchmark</h2>
        <p>On the high-speed oval at Papenburg, verified by independent Dewesoft telemetry, the Nevera R accelerated from 0 to 400 km/h (248.5 mph) in 19.3 seconds, and brought itself to a dead stop in another 7.5 seconds. Total time: 26.83 seconds—besting the Koenigsegg Regera by more than a full second.</p>
      `
    },
    {
      title: 'Ducati Panigale V4 S 2027 First Ride: MotoGP Aerodynamics Brought to the Road',
      subtitle: 'With revised Desmosedici Stradale V4 engine and seamless Brembo Hypure calipers, Borgo Panigale sets a new superbike benchmark.',
      slug: 'ducati-panigale-v4s-2027-first-ride-review',
      cat: 'bikes',
      author: 'marcus-sterling',
      reading_time: 5,
      views: 28310,
      is_featured: true,
      is_trending: true,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Ducati Panigale V4 S on circuit',
      featured_image_caption: 'Testing the 2027 Panigale V4 S at the Autodromo Vallelunga Piero Taruffi.',
      tags: ['sportbikes', 'motogp', 'track-test'],
      excerpt: 'Ducati\'s flagship superbike undergoes its most extensive chassis revolution in six years. Symmetrical swingarm, Öhlins Smart EC 3.0, and 216 horsepower of Italian fury.',
      content: `
        <p class="lead">Lifting the visor after five blistering laps around Vallelunga, your pulse races at 170 BPM. The 2027 Ducati Panigale V4 S isn't merely a fast motorcycle—it is an instrument of telemetry and sheer adrenaline.</p>
        <h2>Chassis Evolution: The Double-Sided Swingarm Returns</h2>
        <p>The headline controversy among Ducatisti was the transition from the iconic single-sided swingarm to a hollow cast double-sided swingarm. Yet the stopwatch does not lie: the new setup yields a 37% reduction in lateral stiffness while keeping torsional stiffness rock solid, allowing the rear Pirelli Diablo Supercorsa SP V4 tire to deform predictably and generate massive mechanical grip at 60 degrees of lean.</p>
        <h2>Electronics That Anticipate the Rider</h2>
        <p>The Ducati Vehicle Observer (DVO) algorithm synthesizes data from 70 simulated sensors across the 6-axis IMU. Cornering ABS now incorporates Race eCBS, which automatically introduces measured rear brake drag when the front lever is squeezed, squaring off corner entries like Francesco Bagnaia on a qualifying flyer.</p>
      `
    },
    {
      title: 'Ferrari vs McLaren: 296 GTB Against Artura Spider in the Alpine Passes',
      subtitle: 'Twin-turbo V6 hybrids go head-to-head on the Stelvio Pass. Which electrified supercar delivers the purest driving connection?',
      slug: 'ferrari-296-gtb-vs-mclaren-artura-spider-alpine-showdown',
      cat: 'reviews',
      author: 'alex-rivera',
      reading_time: 8,
      views: 34120,
      is_featured: true,
      is_trending: true,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Supercar comparison in Alpine mountain pass',
      featured_image_caption: 'Ferrari 296 GTB and McLaren Artura Spider carving through the Stelvio hairpins at dawn.',
      tags: ['comparison', 'supercars', 'track-test'],
      excerpt: 'Both pack wide-angle 120-degree turbo V6 engines paired with electric torque fill. We took both over 1,200 kilometers of switchbacks to determine the definitive mid-engine hybrid champion.',
      content: `
        <p class="lead">Dawn breaks across the high peaks of the Stelvio Pass, crisp Alpine air stinging the nostrils while two twin-turbo 120-degree hot-V six-cylinders tick as their exhausts cool. This is the new golden age of electrified exotica.</p>
        <h2>The Philosophies: Maranello Fireworks vs Woking Precision</h2>
        <p>The Ferrari 296 GTB punches with 819 combined horsepower. Its short wheelbase and hyper-responsive electric steering make it pivot with the urgency of a competition kart. Squeeze the accelerator and the electric motor fills the fractional turbo lag before the turbos produce a crescendo of operatic acoustic brilliance.</p>
        <p>By contrast, the McLaren Artura Spider prioritizes hydraulic steering feedback—a dying art in the modern automotive world. Through every ripple in the asphalt, the Artura communicates road texture directly to your palms, offering telepathic brake modulation through its unassisted carbon stoppers.</p>
        <h2>Verdict</h2>
        <p>While the McLaren delivers the purer steering feel, the Ferrari's explosive powertrain dynamics, playful rear-end slip control, and stunning cabin design give Maranello the razor-thin victory in our comprehensive 2026 shootout.</p>
      `
    },
    {
      title: 'Formula 1 2026 Regulations Explained: Active Aero, 50% EV Power, and 100% Sustainable Fuels',
      subtitle: 'The biggest technical rules shakeup in Grand Prix racing history arrives with lighter cars, manual override modes, and close-quarters overtaking.',
      slug: 'formula-1-2026-regulations-active-aero-sustainable-fuels',
      cat: 'motorsport',
      author: 'liam-campbell',
      reading_time: 7,
      views: 41200,
      is_featured: false,
      is_trending: true,
      is_breaking: true,
      featured_image: 'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Formula 1 racing car at speed',
      featured_image_caption: 'The FIA concept render for the 2026 agile Formula 1 chassis.',
      tags: ['formula-1', 'motorsport', 'aerodynamics'],
      excerpt: 'Gone is the MGU-H. In comes a 350 kW MGU-K motor generator, movable front and rear wings, and cars that are 30 kg lighter and 100 mm narrower.',
      content: `
        <p class="lead">Grand Prix racing stands at the threshold of its most profound transformation in decades. The 2026 FIA Formula 1 regulations are engineered around three pillars: agile car dimensions, equal 50/50 power split between ICE and electric motors, and 100% drop-in sustainable synthetic fuels.</p>
        <h2>Active Aerodynamics: Z-Mode and X-Mode</h2>
        <p>The traditional DRS (Drag Reduction System) is superseded by two distinct aerodynamic states: 'Z-Mode' for high downforce cornering, and 'X-Mode' for low drag straight-line velocity. Both the front wing flaps and rear wing elements will articulate synchronously, keeping balance stable while drastically slashing wake turbulence for trailing cars.</p>
        <h2>Manual Override Engine Mode</h2>
        <p>To replace DRS-only overtakes, a 'Manual Override Mode' (MOM) allows trailing drivers within one second to deploy maximum electrical energy up to 337 km/h, providing an on-demand boost to draft past rivals into heavy braking zones.</p>
      `
    },
    {
      title: 'Solid-State Battery Breakthrough: QuantumScape and Automakers Announce 1,000 km Real-World Range',
      subtitle: 'Zero dendrites, 12-minute 10-to-80% ultra-fast charging, and 450 Wh/kg energy density entering pilot series production.',
      slug: 'solid-state-battery-breakthrough-1000km-range-ev',
      cat: 'technology',
      author: 'elena-vance',
      reading_time: 5,
      views: 29800,
      is_featured: false,
      is_trending: true,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1558441719-8b449c6ff673?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Electric vehicle chassis and battery technology',
      featured_image_caption: 'Advanced ceramic separator cells ready for pilot-line automotive integration.',
      tags: ['battery-tech', 'electric-vehicles', 'technology'],
      excerpt: 'The holy grail of electric mobility is no longer theoretical. Ceramic electrolyte separators eliminate fire risks while nearly doubling volumetric energy density compared to current lithium-ion cells.',
      content: `
        <p class="lead">Range anxiety and cold-weather degradation will soon be relics of EV history. Automotive tier-1 suppliers and battery innovators have confirmed the start of pilot cell manufacturing for solid-state batteries with ceramic separators.</p>
        <h2>The Chemistry Shift</h2>
        <p>By replacing the flammable liquid electrolyte with a proprietary flexible ceramic solid separator, engineers have successfully eliminated lithium dendrite formation. This enables pure lithium-metal anodes, achieving over 450 Watt-hours per kilogram—a monumental leap over standard 260 Wh/kg cells.</p>
        <h2>Charging at Petrol-Pump Speeds</h2>
        <p>Because solid electrolytes withstand high temperatures without thermal runaway hazards, sustained 400 kW charging curves can take a 100 kWh battery pack from 10% to 80% state-of-charge in less than 12 minutes.</p>
      `
    },
    {
      title: 'BMW M5 Touring 2026: 717 Horsepower V8 Hybrid Estate Tested on the Autobahn',
      subtitle: 'The wagon is back. Twin-turbo 4.4-liter V8 meets an electric e-motor in an ultra-versatile 305 km/h family hauler.',
      slug: 'bmw-m5-touring-2026-autobahn-test-review',
      cat: 'cars',
      author: 'alex-rivera',
      reading_time: 6,
      views: 25400,
      is_featured: false,
      is_trending: false,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'High performance wagon on open highway',
      featured_image_caption: 'Cruising at high triple-digit speeds on unrestricted sections of the German A8.',
      tags: ['supercars', 'luxury-suvs', 'track-test'],
      excerpt: 'With 1,000 Nm of torque and a 500-liter boot, BMW M Division delivers the ultimate two-faced weapon: tranquil zero-emissions commuter in town, missile on the derestricted Autobahn.',
      content: `
        <p class="lead">Few automotive categories command the cult adoration of a high-performance estate wagon. The return of the BMW M5 Touring marks a watershed moment for enthusiasts who demand hypercar performance without giving up weekend road trip practicality.</p>
        <h2>Dual Personality</h2>
        <p>With an 18.6 kWh battery nestled under the floorboards, the M5 Touring can glide in pure electric silence for up to 67 kilometers. But depress the red M1 button on the thick Alcantara steering wheel, and the 4.4-liter twin-turbocharged S68 V8 roars to life, working in concert with the transmission-integrated e-motor to deliver 717 brake horsepower.</p>
      `
    },
    {
      title: 'KTM 1390 Super Duke R Evo Review: The Beast Reclaims Its Naked Crown',
      subtitle: 'Cam-shift technology, WP semi-active suspension, and 190 hp packed into a predatory 200 kg streetfighter package.',
      slug: 'ktm-1390-super-duke-r-evo-review-naked-bike',
      cat: 'bikes',
      author: 'marcus-sterling',
      reading_time: 5,
      views: 19800,
      is_featured: false,
      is_trending: false,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'KTM Super Duke naked motorcycle',
      featured_image_caption: 'Testing the 1390 Super Duke R Evo on mountain twisties and closed circuit.',
      tags: ['sportbikes', 'track-test'],
      excerpt: 'KTM took their already manic LC8 V-twin, bored it out to 1,350 cc, added variable valve timing, and produced a machine that redefines the hyper-naked motorcycle segment.',
      content: `
        <p class="lead">Mattighofen engineers don't do subtle. The 1390 Super Duke R Evo looks like an angry robotic insect ready to strike, and when you open the throttle in third gear, the front wheel effortlessly floats into the sky under precise electronics surveillance.</p>
        <h2>Cam-Shift Innovation</h2>
        <p>The variable valve timing system switches between two distinct intake cam profiles at 6,000 RPM. Below that threshold, fueling is docile and smooth for city navigation; above it, the engine breathes with unrestrained violence, producing 145 Nm of torque that pulls relentlessly toward the redline.</p>
      `
    },
    {
      title: 'Global Automotive Industry Q3 2026 Report: Consolidation, Tariff Wars, and European EV Shift',
      subtitle: 'Legacy manufacturers restructure production lines as software-defined vehicles become the central battleground for market share.',
      slug: 'global-automotive-industry-q3-2026-report-tariffs-ev-restructure',
      cat: 'industry',
      author: 'editorial',
      reading_time: 6,
      views: 18450,
      is_featured: false,
      is_trending: false,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Modern automotive robotic assembly line',
      featured_image_caption: 'Automated gigafactory robotics in operation at an advanced European manufacturing plant.',
      tags: ['autonomous', 'battery-tech'],
      excerpt: 'From joint venture battery gigafactories to new trade barriers across North America and Europe, our comprehensive quarterly analysis breaks down where the automotive economy is heading.',
      content: `
        <p class="lead">The third quarter of 2026 has witnessed unprecedented realignments across the global automotive industrial complex. Rising regulatory targets, volatile raw material costs, and aggressive platform sharing define the executive landscape.</p>
        <h2>Platform Standardization</h2>
        <p>To reduce multi-billion-dollar R&D expenditures, European and Asian OEMs are entering unexpected strategic alliances. Joint chassis development and shared battery module architectures are lowering entry-level EV manufacturing costs while preserving brand-specific styling and interior HMI software.</p>
      `
    },
    {
      title: 'Top 10 Upcoming Supercars and Performance Vehicles Arriving in 2027',
      subtitle: 'From Ferrari\'s next halo hypercar to electric Corvette prototypes, here is what automotive enthusiasts should anticipate.',
      slug: 'top-10-upcoming-supercars-performance-vehicles-2027',
      cat: 'upcoming',
      author: 'alex-rivera',
      reading_time: 7,
      views: 31200,
      is_featured: false,
      is_trending: true,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Concept supercar silhouette in studio light',
      featured_image_caption: 'Aerodynamic wind-tunnel clay model of next-generation hypercar concept.',
      tags: ['concept-cars', 'supercars', 'hypercars'],
      excerpt: 'We have scoured test mule spy shots, trademark filings, and insider supply chain reports to bring you the definitive guide to the upcoming generation of high-octane machines.',
      content: `
        <p class="lead">The automotive pipeline for 2027 promises a dramatic collision between the zenith of hybrid combustion engineering and second-generation solid-state electric drivetrains. Here are the ten models our editorial team is tracking closest.</p>
        <h2>1. The Ferrari F250 Hypercar</h2>
        <p>Succeeding the LaFerrari, Maranello\'s next pinnacle hypercar incorporates hybrid Le Mans Hypercar (499P) racing technology. Expect a mid-mounted 3.0-liter twin-turbo V6 with electric front axle drive delivering north of 1,000 horsepower.</p>
        <h2>2. Chevrolet Corvette Zora</h2>
        <p>Combining the 5.5-liter flat-plane crank twin-turbo V8 from the ZR1 with the front-drive electric motor from the E-Ray, the Corvette Zora is poised to deliver all-wheel-drive traction and 1,200+ horsepower at a fraction of European exotic prices.</p>
      `
    },
    {
      title: 'Essential Track Day Guide: Preparation, Tire Pressures, and High-Temperature Brake Fluids',
      subtitle: 'Everything you need to know before taking your road car onto a racing circuit without burning through pads or overheating oil.',
      slug: 'essential-track-day-guide-preparation-tire-pressures-brake-fluids',
      cat: 'tips-guides',
      author: 'alex-rivera',
      reading_time: 6,
      views: 16900,
      is_featured: false,
      is_trending: false,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1563720223185-11003d516935?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Sports car in track paddock with tire pressure gauge',
      featured_image_caption: 'Checking hot tire pressures immediately following a 20-minute track session.',
      tags: ['track-test', 'supercars'],
      excerpt: 'Taking your pride and joy to a track day is one of motoring\'s greatest joys. But without proper preparation, you risk boiling brake fluid or blistering tire shoulders.',
      content: `
        <p class="lead">Circuit driving exerts stresses on a production vehicle that no highway speed can replicate. From sustained lateral G-forces starving oil sumps to brake discs glowing at 650°C, preparation is the difference between personal best laps and an expensive tow home.</p>
        <h2>1. High-Boiling-Point Brake Fluid is Non-Negotiable</h2>
        <p>Standard DOT 4 brake fluid boils around 230°C dry and as low as 155°C once it absorbs moisture. Upgrade to racing fluid (such as Castrol SRF or Motul RBF 660) with a dry boiling point over 310°C to ensure rock-solid pedal feel throughout the afternoon.</p>
        <h2>2. Managing Hot vs Cold Tire Pressures</h2>
        <p>Never rely on your street cold tire pressures. On track, tire internal temperatures will elevate pressures by 6 to 10 PSI. Drop your cold pressures by 4 to 6 PSI before heading out, and bleed them back down to recommended hot operating targets immediately upon entering the pit lane.</p>
      `
    },
    {
      title: 'Top High-Performance Carbon Fiber Upgrades and Forged Wheels for 2026',
      subtitle: 'Unsprung mass reduction, titanium exhaust systems, and functional aero add-ons that actually improve lap times.',
      slug: 'high-performance-carbon-fiber-upgrades-forged-wheels-2026',
      cat: 'accessories',
      author: 'marcus-sterling',
      reading_time: 4,
      views: 14200,
      is_featured: false,
      is_trending: false,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Carbon fiber wheels and ceramic brakes',
      featured_image_caption: 'Ultra-lightweight forged carbon fiber wheel saving 4.2 kg of unsprung mass per corner.',
      tags: ['aerodynamics', 'supercars'],
      excerpt: 'Not all aftermarket accessories are created equal. We test genuine wind-tunnel tested aero components, titanium exhaust systems, and forged monoblock wheels.',
      content: `
        <p class="lead">Weight is the enemy of all vehicular dynamics. When modifying a performance vehicle, shaving unsprung rotating mass yields dividends in acceleration, braking deceleration, and suspension compliance.</p>
        <h2>The Magic of Monoblock Forged Wheels</h2>
        <p>Forged 6061-T6 aerospace-grade aluminum wheels typically reduce weight by 3 to 5 kilograms per corner compared to standard cast alloy wheels. This dramatically reduces the gyroscopic inertia required to spin and stop the wheel assembly.</p>
      `
    },
    {
      title: 'Goodwood Festival of Speed 2026 Highlights: Record Hillclimb Runs and Exotic Debuts',
      subtitle: 'The cathedral of speed delivers sensational action with vintage racers, screaming V10s, and groundbreaking concept debuts.',
      slug: 'goodwood-festival-of-speed-2026-highlights-record-hillclimb',
      cat: 'events',
      author: 'liam-campbell',
      reading_time: 5,
      views: 22100,
      is_featured: false,
      is_trending: true,
      is_breaking: false,
      featured_image: 'https://images.unsplash.com/photo-1541348263662-e0c8de4259ba?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Classic and modern race cars at speed festival',
      featured_image_caption: 'Crowds gather along the hay bales as supercars assault Lord March\'s famous 1.16-mile hillclimb.',
      tags: ['concept-cars', 'motorsport'],
      excerpt: 'From 1980s turbo Formula 1 monsters spitting flames to the latest one-off coachbuilt hypercars, our dispatch from West Sussex captures the finest automotive festival on Earth.',
      content: `
        <p class="lead">There is no gathering on the automotive calendar quite like Goodwood. Nestled in the rolling Sussex countryside, the hillclimb course offers spectators an intimate proximity to automotive royalty that simply cannot be found anywhere else.</p>
        <h2>The Shootout Spectacle</h2>
        <p>Sunday afternoon\'s Timed Shootout saw modern electric hillclimb specials square off against legendary Can-Am prototypes. The acoustic contrast between whisper-quiet 2,000-hp electric downforce monsters and screaming 3.5-liter V10 Formula 1 engines left the 150,000-strong crowd breathless.</p>
      `
    },
    {
      title: 'Lamborghini Temerario First Look: 907 HP Twin-Turbo V8 Revs to an Astonishing 10,000 RPM',
      subtitle: 'Sant\'Agata Bolognese bids farewell to the Huracán with a ground-up twin-turbo hybrid supercar featuring flat-plane crank fury.',
      slug: 'lamborghini-temerario-first-look-twin-turbo-v8-10000rpm',
      cat: 'news',
      author: 'alex-rivera',
      reading_time: 6,
      views: 38700,
      is_featured: true,
      is_trending: true,
      is_breaking: true,
      featured_image: 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=1600&q=85',
      featured_image_alt: 'Yellow Lamborghini supercar on dramatic open road',
      featured_image_caption: 'The all-new Lamborghini Temerario showcasing its aggressive hexagon-themed aerodynamics.',
      tags: ['supercars', 'track-test', 'hypercars'],
      excerpt: 'Say hello to 10,000 RPM. Lamborghini\'s brand-new bespoke 4.0-liter twin-turbo V8 combines three electric motors to deliver 920 CV in a stunning mid-engine package.',
      content: `
        <p class="lead">Replacing a legend is the most daunting task in the supercar arena. The Huracán\'s naturally aspirated V10 was widely considered one of the greatest combustion engines ever manufactured. But Lamborghini\'s engineering team hasn\'t retreated—they\'ve raised the bar to astronomical heights.</p>
        <h2>10,000 RPM in a Twin-Turbo Production Car</h2>
        <p>The beating heart of the Temerario is an entirely new 4.0-liter twin-turbocharged V8 with a flat-plane crankshaft and titanium connecting rods. While most turbo engines run out of breath at 7,000 RPM, the Temerario screams all the way to 10,000 RPM, producing an electrifying operatic wail that silences critics of turbocharging.</p>
        <h2>Three Axial-Flux Motors</h2>
        <p>Three oil-cooled axial-flux electric motors support the powertrain: one nestled between the V8 and the eight-speed dual-clutch transmission, and two on the front axle. This delivers all-wheel drive, seamless electric torque vectoring, and 0-100 km/h in a jaw-dropping 2.7 seconds.</p>
      `
    }
  ];

  // Insert articles
  const insertedArticles = [];
  for (const a of articles) {
    const catId = catMap[a.cat] || catMap['news'];
    const authorId = authorMap[a.author] || authorMap['editorial'];

    const res = await query(`
      INSERT INTO articles (
        title, subtitle, slug, content, excerpt, featured_image, featured_image_alt,
        featured_image_caption, category_id, author_id, created_by, status,
        is_featured, is_trending, is_breaking, views, reading_time, seo_title,
        seo_description, seo_keywords, published_at, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'published',
        $12, $13, $14, $15, $16, $17, $18, $19, NOW() - (RANDOM() * INTERVAL '14 days'), NOW(), NOW()
      )
      ON CONFLICT (slug) DO UPDATE SET
        title = EXCLUDED.title,
        subtitle = EXCLUDED.subtitle,
        content = EXCLUDED.content,
        excerpt = EXCLUDED.excerpt,
        featured_image = EXCLUDED.featured_image,
        views = EXCLUDED.views,
        is_featured = EXCLUDED.is_featured,
        is_trending = EXCLUDED.is_trending,
        is_breaking = EXCLUDED.is_breaking,
        category_id = EXCLUDED.category_id,
        author_id = EXCLUDED.author_id,
        status = 'published'
      RETURNING id, title, slug, is_featured
    `, [
      a.title, a.subtitle, a.slug, a.content, a.excerpt, a.featured_image, a.featured_image_alt,
      a.featured_image_caption, catId, authorId, adminId,
      a.is_featured, a.is_trending, a.is_breaking, a.views, a.reading_time,
      `${a.title} | Motor Times`, a.excerpt, a.tags.join(', ')
    ]);

    const artId = res.rows[0].id;
    insertedArticles.push({ id: artId, slug: a.slug, is_featured: a.is_featured });

    // Link tags
    for (const tagSlug of a.tags) {
      const tagId = tagMap[tagSlug];
      if (tagId) {
        await query(`
          INSERT INTO article_tags (article_id, tag_id) VALUES ($1, $2)
          ON CONFLICT DO NOTHING
        `, [artId, tagId]);
      }
    }
  }
  console.log(`✅ Seeded ${insertedArticles.length} premium automotive articles.`);

  // 5. Wire up Homepage settings slots
  const porsche = insertedArticles.find(a => a.slug.includes('porsche')) || insertedArticles[0];
  const rimac = insertedArticles.find(a => a.slug.includes('rimac')) || insertedArticles[1];
  const ducati = insertedArticles.find(a => a.slug.includes('ducati')) || insertedArticles[2];
  const lambo = insertedArticles.find(a => a.slug.includes('temerario')) || insertedArticles[3];
  const ferrari = insertedArticles.find(a => a.slug.includes('ferrari')) || insertedArticles[4];

  const slotBindings = [
    { slot: 'hero_main', article_id: porsche.id },
    { slot: 'hero_secondary_1', article_id: rimac.id },
    { slot: 'hero_secondary_2', article_id: ducati.id },
    { slot: 'hero_secondary_3', article_id: lambo.id },
    { slot: 'featured_review', article_id: ferrari.id },
  ];

  for (const b of slotBindings) {
    await query(`
      INSERT INTO homepage_settings (slot_name, article_id)
      VALUES ($1, $2)
      ON CONFLICT (slot_name) DO UPDATE SET article_id = EXCLUDED.article_id
    `, [b.slot, b.article_id]);
  }
  console.log('✅ Wired up homepage hero and featured slots.');

  // 6. Advertisements
  const adsData = [
    {
      name: 'Pirelli P-Zero Ultra High Performance',
      position: 'header_banner',
      image_url: 'https://images.unsplash.com/photo-1578844251758-2f71da64c96f?auto=format&fit=crop&w=970&q=80',
      link_url: 'https://www.motortimes.com',
      alt_text: 'Pirelli P-Zero Official High Performance Tire Sponsor'
    },
    {
      name: 'Brembo Racing Carbon Ceramic Systems',
      position: 'sidebar_top',
      image_url: 'https://images.unsplash.com/photo-1544829099-b9a0c07fad1a?auto=format&fit=crop&w=400&q=80',
      link_url: 'https://www.motortimes.com',
      alt_text: 'Brembo Carbon Ceramic Brake Systems'
    },
    {
      name: 'Motul 300V Motorsport Synthetic Lubricants',
      position: 'in_article',
      image_url: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=800&q=80',
      link_url: 'https://www.motortimes.com',
      alt_text: 'Motul 300V Motorsport Synthetic Engine Oils'
    }
  ];

  for (const ad of adsData) {
    await query(`
      INSERT INTO advertisements (name, position, image_url, link_url, alt_text, is_active, created_by)
      VALUES ($1, $2, $3, $4, $5, true, $6)
      ON CONFLICT DO NOTHING
    `, [ad.name, ad.position, ad.image_url, ad.link_url, ad.alt_text, adminId]);
  }
  console.log('✅ Seeded advertisements for header, sidebar, and articles.');

  // 7. Seed Sample Comments
  const firstArt = insertedArticles[0];
  if (firstArt) {
    const commentsData = [
      { name: 'Sebastian Webber', email: 'seb.webber@speedmail.com', content: '9,200 RPM in 2027 is an absolute engineering triumph. The active aero airbrake is pure Le Mans tech on public tarmac!' },
      { name: 'Claire Dubois', email: 'claire@autovision.fr', content: 'Incredible breakdown of the PTV+ telemetry. I love that Porsche preserved physical rotary dials instead of burying chassis calibration in a touchscreen!' }
    ];
    for (const c of commentsData) {
      await query(`
        INSERT INTO comments (article_id, author_name, author_email, content, is_approved)
        VALUES ($1, $2, $3, $4, true)
        ON CONFLICT DO NOTHING
      `, [firstArt.id, c.name, c.email, c.content]);
    }
    console.log('✅ Seeded approved comments on headline article.');
  }

  // 8. Breaking news ticker items
  await query(`DELETE FROM breaking_news`);
  await query(`
    INSERT INTO breaking_news (text, url, is_active, sort_order) VALUES
    ('BREAKING: 2027 Porsche 911 GT3 RS sets unofficial 6:42.8 Nürburgring lap record', '/article/2027-porsche-911-gt3-rs-unleashed-active-aerodynamics', true, 1),
    ('WORLD RECORD: Rimac Nevera R clocks 0-400-0 km/h in 26.8 seconds', '/article/rimac-nevera-r-world-record-hypercar', true, 2),
    ('F1 2026: FIA approves active aerodynamics and 100% sustainable fuels regulations', '/article/formula-1-2026-regulations-active-aero-sustainable-fuels', true, 3),
    ('FIRST LOOK: Lamborghini Temerario 907 HP twin-turbo V8 revs to 10,000 RPM', '/article/lamborghini-temerario-first-look-twin-turbo-v8-10000rpm', true, 4)
  `);
  console.log('✅ Seeded live breaking news ticker items.');

  console.log('🏁 Motor Times content seeding completed successfully!');
}

if (require.main === module) {
  seedRichContent()
    .then(() => {
      console.log('All done!');
      process.exit(0);
    })
    .catch(e => {
      console.error('Seeding failed:', e);
      process.exit(1);
    });
}

module.exports = { seedRichContent };
