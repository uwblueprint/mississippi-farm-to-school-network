declare module '@mapbox/mapbox-gl-geocoder' {
	import type { IControl, Map } from 'mapbox-gl';

	export interface GeocoderResult {
		id?: string | number;
		place_name: string;
		center: [number, number];
		properties?: Record<string, unknown> | null;
		/** The larger places a result is in, such as its state (`region.*`). */
		context?: { id: string; short_code?: string }[];
	}

	export default class MapboxGeocoder implements IControl {
		constructor(options?: Record<string, unknown>);
		onAdd(map: Map): HTMLElement;
		onRemove(): void;
		on(type: 'result', listener: (event: { result: GeocoderResult }) => void): this;
		clear(): void;
	}
}
