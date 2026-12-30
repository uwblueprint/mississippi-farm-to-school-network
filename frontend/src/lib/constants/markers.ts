import type { FarmMarkerType } from '$lib/types/farm';

export type MarkerMeta = {
	color: string;
	label: string;
	icon: string;
};

export const MARKER_META: Record<FarmMarkerType, MarkerMeta> = {
	farm: {
		color: '#587244',
		label: 'Mississippi Farm',
		icon: '/images/map/mapMarkers/mississippiFarmIcon.svg'
	},
	market: {
		color: '#ea580c',
		label: 'Farmers Market',
		icon: '/images/map/mapMarkers/farmersMarketIcon.svg'
	},
	csa: {
		color: '#7c3aed',
		label: 'CSA Available',
		icon: '/images/map/mapMarkers/CSAFarmsIcon.svg'
	},
	pickup: {
		color: '#db2777',
		label: 'Pickup',
		icon: '/images/map/mapMarkers/pickupIcon.svg'
	},
	farmstand: {
		color: '#16a34a',
		label: 'Farm Stand',
		icon: '/images/map/mapMarkers/farmStandIcon.svg'
	},
	foodhub: {
		color: '#0369a1',
		label: 'Food Hub',
		icon: '/images/map/mapMarkers/foodHubIcon.svg'
	}
};

export const MARKER_TYPE_ORDER: FarmMarkerType[] = [
	'farm',
	'market',
	'csa',
	'pickup',
	'farmstand',
	'foodhub'
];
