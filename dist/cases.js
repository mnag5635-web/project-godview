export const categories = {
  nature: { label: 'Disasters', color: '#ff9e6d' },
  cyber: { label: 'Cyber', color: '#bf9dff' },
  infrastructure: { label: 'Infrastructure', color: '#58dec0' },
  transport: { label: 'Transport', color: '#ffc86d' },
  weather: { label: 'Weather', color: '#73baff' },
  geopolitics: { label: 'Geopolitics', color: '#ff8294' },
  economy: { label: 'Economy', color: '#e5df83' },
  news: { label: 'World news', color: '#f4a5c3' }
};

const nasa = { label: 'NASA · Satellite observations', url: 'https://science.nasa.gov/mission/aura/aura-measurements-of-an-underwater-volcano-eruption/' };
const noaa = { label: 'NOAA · Incident record', url: 'https://response.restoration.noaa.gov/oil-and-chemical-spills/significant-incidents/oil-spill-near-lima-peru' };
const cable = { label: 'The Record · Cable restoration', url: 'https://therecord.media/tonga-submarine-cable-repaired-restoring-internet-after-eruption' };
const crowd = { label: 'CrowdStrike · Incident review', url: 'https://www.crowdstrike.com/en-us/blog/falcon-content-update-preliminary-post-incident-report/' };
const microsoft = { label: 'Microsoft · Outage response', url: 'https://blogs.microsoft.com/blog/2024/07/20/helping-our-customers-through-the-crowdstrike-outage/' };
const reuters = { label: 'Reuters · Delta disruption', url: 'https://www.reuters.com/business/aerospace-defense/delta-cancels-another-600-flights-monday-wake-cyber-outage-2024-07-22/' };
const esa = { label: 'ESA · Satellite observations', url: 'https://www.esa.int/nb/media/suez-canal-traffic-jam-seen-from-space' };
const unctad = { label: 'UNCTAD · Review of Maritime Transport', url: 'https://unctad.org/system/files/official-document/rmt2021_en_0.pdf#page=59' };

export const cases = [
  {
    id: 'tonga', title: 'Tonga · A shock across the Pacific', view: [-124, -11],
    summary: 'An underwater eruption sent waves across the Pacific and severed Tonga’s main international internet connection.',
    events: [
      { id:'tonga-eruption', title:'Underwater volcano erupts', short:'Hunga Tonga', category:'nature', place:'Hunga Tonga–Hunga Haʻapai', coords:[-175.38,-20.55], time:'2022-01-15', description:'The Hunga Tonga–Hunga Haʻapai eruption sent an enormous plume into the atmosphere and triggered tsunami alerts around the world.', metric:'NASA measured a plume reaching up to 57 km.', sources:[nasa] },
      { id:'peru-spill', title:'Oil spills during tanker transfer', short:'Peru oil spill', category:'infrastructure', place:'La Pampilla, Peru', coords:[-77.16,-11.95], time:'2022-01-15', description:'Crude oil spilled during a tanker transfer north of Lima. NOAA’s incident record says unusual waves from the Tonga eruption were blamed in part for the discharge.', metric:'Attribution is partial and reported.', sources:[noaa] },
      { id:'tonga-cable', title:'International cable goes offline', short:'Cable outage', category:'infrastructure', place:'Nukuʻalofa, Tonga · service area', coords:[-175.2,-21.14], time:'2022-01-15', description:'Tonga lost its main international submarine cable after the eruption and tsunami. The marker represents the affected service area.', sources:[cable] },
      { id:'tonga-restored', title:'International cable service returns', short:'Cable restored', category:'infrastructure', place:'Nukuʻalofa, Tonga · service area', coords:[-175.2,-21.14], time:'2022-02-22', description:'Repairs returned the main international cable to service and restored data access for many residents.', metric:'Service returned roughly five weeks after the eruption.', sources:[cable] }
    ],
    edges: [
      { from:'tonga-eruption', to:'peru-spill', label:'Reported contributing factor', note:'NOAA records unusual waves as a reported partial contributor to the spill.', source:noaa },
      { from:'tonga-eruption', to:'tonga-cable', label:'Documented disruption', note:'The eruption and tsunami were followed by loss of the main international connection.', source:cable },
      { from:'tonga-cable', to:'tonga-restored', label:'Restoration', note:'Repair returned the same international cable to service.', source:cable }
    ]
  },
  {
    id: 'crowdstrike', title: 'CrowdStrike · One update, global downtime', view: [-102, 29],
    summary: 'A faulty endpoint security update interrupted Windows systems and cascaded into airline operations.',
    events: [
      { id:'falcon', title:'Faulty Falcon content update ships', short:'Falcon update', category:'cyber', place:'Austin, US · vendor headquarters', coords:[-97.74,30.27], time:'2024-07-19T04:09:00Z', description:'CrowdStrike released a Falcon Sensor content configuration update that caused Windows system crashes. The marker represents the vendor’s headquarters.', metric:'Update release · 04:09 UTC', sources:[crowd] },
      { id:'windows', title:'Windows outages are assessed', short:'Windows impact', category:'infrastructure', place:'Redmond, US · Microsoft headquarters', coords:[-122.12,47.67], time:'2024-07-20', description:'Microsoft published its estimate of the worldwide impact. The marker represents Microsoft’s headquarters, while affected devices were distributed globally.', metric:'Microsoft estimated about 8.5 million affected Windows devices.', sources:[microsoft] },
      { id:'delta', title:'Delta flight cancellations continue', short:'Delta disruption', category:'transport', place:'Atlanta, US · airline headquarters', coords:[-84.42,33.64], time:'2024-07-22', description:'The outage continued to disrupt Delta operations days after the update. Reuters reported that critical Windows-based airline applications were rendered inoperable on Friday.', sources:[reuters] }
    ],
    edges: [
      { from:'falcon', to:'windows', label:'Documented technical impact', note:'Microsoft attributes the disruption to CrowdStrike’s released update.', source:microsoft },
      { from:'falcon', to:'delta', label:'Documented operational impact', note:'Reuters linked Delta’s continuing disruptions to the Friday outage.', source:reuters }
    ]
  },
  {
    id: 'suez', title: 'Suez · The cost of a chokepoint', view: [32, 26],
    summary: 'One ship blocked a shortcut between the Mediterranean and the Red Sea for nearly a week.',
    events: [
      { id:'suez-grounding', title:'Ever Given runs aground', short:'Grounding', category:'transport', place:'Southern Suez Canal, Egypt', coords:[32.57,30.02], time:'2021-03-23', description:'The container ship Ever Given grounded in the canal while traveling from China to the Netherlands. The grounding obstructed passage through the canal.', sources:[esa,unctad] },
      { id:'suez-queue', title:'Satellite imagery shows traffic backing up', short:'Ship queue', category:'transport', place:'Gulf of Suez, Egypt · area shown', coords:[32.68,29.85], time:'2021-03-25', description:'Copernicus Sentinel-1 radar imagery showed vessels waiting near the canal. The point represents the broader waiting area.', sources:[esa] },
      { id:'suez-open', title:'Canal blockage ends', short:'Passage reopens', category:'infrastructure', place:'Southern Suez Canal, Egypt', coords:[32.57,30.02], time:'2021-03-29', description:'The blockage ended on March 29. UNCTAD’s annual review used the episode to illustrate the pressure on key infrastructure in the global maritime transport system.', metric:'Blockage documented from March 23 to 29.', sources:[unctad] }
    ],
    edges: [
      { from:'suez-grounding', to:'suez-queue', label:'Documented bottleneck', note:'Satellite imagery recorded vessels waiting while the canal was blocked.', source:esa },
      { from:'suez-grounding', to:'suez-open', label:'Resolution', note:'UNCTAD records the end of the same blockage on March 29.', source:unctad }
    ]
  }
];