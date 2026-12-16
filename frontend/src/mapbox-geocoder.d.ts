declare module '@mapbox/mapbox-gl-geocoder' {
	import type { IControl, Map } from 'mapbox-gl';

	export interface GeocoderResult {
		id?: string | number;
		place_name: string;
		center: [number, number];
		properties?: Record<string, unknown> | null;
	}

	export default class MapboxGeocoder implements IControl {
		constructor(options?: Record<string, unknown>);
		onAdd(map: Map): HTMLElement;
		onRemove(): void;
		on(type: 'result', listener: (event: { result: GeocoderResult }) => void): this;
		clear(): void;
	}
}
