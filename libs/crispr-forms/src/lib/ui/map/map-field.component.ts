import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  isDevMode,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  AutocompleteFieldConfig,
  ControlType,
  MapFieldConfig,
  TftMapMarker,
} from '../../utils';
import {
  GoogleMap,
  MapInfoWindow,
  MapMarker,
  MapGeocoder,
} from '@angular/google-maps';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  BehaviorSubject,
  debounceTime,
  defer,
  EMPTY,
  filter,
  map,
  MonoTypeOperatorFunction,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { AutocompleteFieldComponent } from '../autocomplete-field/autocomplete-field.component';
import { ConnectionPositionPair, OverlayModule } from '@angular/cdk/overlay';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { FieldContainerComponent } from '../field-container';
import { MatButton } from '@angular/material/button';
import { MatInput } from '@angular/material/input';
import { injectFormFieldAppearance } from '../form-field-appearance';

type MapCenter = google.maps.LatLng | google.maps.LatLngLiteral;

/** GoogleMap's own default center (@angular/google-maps 21), which it uses when neither `center` nor `options.center` is set */
const GOOGLE_MAP_DEFAULT_CENTER: MapCenter = {
  lat: 37.421995,
  lng: -122.084092,
};

/** GoogleMap's own default options (@angular/google-maps 21), which it uses when its `options` input is unset */
const GOOGLE_MAP_DEFAULT_OPTIONS: google.maps.MapOptions = {
  center: GOOGLE_MAP_DEFAULT_CENTER,
  zoom: 17,
  mapTypeId: 'roadmap',
};

/**
 * Splits loaded markers into those with a position (each paired with it) and those without one, which are
 * skipped: map-marker would create them but never show them on the map. This is the one place a skipped
 * marker is detected.
 */
function partitionMarkers(markers: TftMapMarker[]) {
  const positioned: {
    marker: TftMapMarker;
    position: NonNullable<TftMapMarker['position']>;
  }[] = [];
  const skipped: { marker: TftMapMarker; index: number }[] = [];
  markers.forEach((marker, index) => {
    const position = marker.position;
    if (position) {
      positioned.push({ marker, position });
    } else {
      skipped.push({ marker, index });
    }
  });
  return { markers, positioned, skipped };
}

type MarkerPartition = ReturnType<typeof partitionMarkers>;

/**
 * In dev mode, warns about the markers that were skipped for having no position, naming each by title, else index.
 * It warns once per distinct set of skipped markers, not per emission: the map's `idle` event re-runs `markers` on
 * every pan and zoom, which would repeat the same warning. Each subscription tracks its own last set.
 */
function warnSkippedMarkers(): MonoTypeOperatorFunction<MarkerPartition> {
  return (partitions) =>
    defer(() => {
      // the names of the last skipped set, '' while none were skipped
      let lastNames = '';
      return partitions.pipe(
        tap(({ skipped }) => {
          const names = skipped
            .map(({ marker, index }) =>
              marker.title ? `"${marker.title}"` : `at index ${index}`
            )
            .join(', ');
          if (names === lastNames) return;
          lastNames = names;
          if (!names || !isDevMode()) return;
          console.warn(
            `crispr-map: skipped ${skipped.length} marker(s) because they have no position: ${names}`
          );
        })
      );
    });
}

const defaultConfig: Partial<MapFieldConfig> = {
  debounceTime: 500,
};

@Component({
  selector: 'crispr-map',
  imports: [
    GoogleMap,
    MapInfoWindow,
    MapMarker,
    ReactiveFormsModule,
    MatFormField,
    MatInput,
    MatLabel,
    AutocompleteFieldComponent,
    FieldContainerComponent,
    MatButton,
    OverlayModule,
  ],
  templateUrl: './map-field.component.html',
  styleUrl: './map-field.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
})
export class MapFieldComponent extends CrisprControlComponent<MapFieldConfig> {
  /**
   * The overlay is positioned to align the top-right corner with the origin's bottom-right corner,
   * and the top-left corner with the origin's bottom-left corner.
   */
  overlayPositions: ConnectionPositionPair[] = [
    {
      originX: 'start',
      originY: 'bottom',
      overlayX: 'start',
      overlayY: 'top',
      offsetY: -26,
    },
    {
      originX: 'end',
      originY: 'bottom',
      overlayX: 'end',
      overlayY: 'top',
    },
  ];
  geoCoder = inject(MapGeocoder);

  infoWindow = viewChild(MapInfoWindow);
  selectedMarker = signal<TftMapMarker | null>(null);

  mapOpen = signal(false);
  /** The configured map options, resolved the way GoogleMap resolves unset ones */
  readonly mapOptions = computed(
    () => this.config().options || GOOGLE_MAP_DEFAULT_OPTIONS
  );
  override defaultConfig = defaultConfig;
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );

  // the config input is never set while fields initialize (this read always gave undefined), and reading a required input then throws
  // holds the suggestion the search field's autocomplete selects
  locationControl = new FormControl<
    google.maps.places.AutocompleteSuggestion | MapFieldConfig['location']
  >(undefined);
  locationGroup = new FormGroup({
    location: this.locationControl,
  });

  locationConfig: AutocompleteFieldConfig = {
    controlType: ControlType.AUTOCOMPLETE,
    controlName: 'location',
    label: 'Location',
    placeholder: 'Enter a location',
    options: async (_group, searchTerm) => {
      if (searchTerm) {
        return new Promise((resolve) => {
          const request: google.maps.places.AutocompleteRequest = {
            includedPrimaryTypes: [
              'postal_code',
              'administrative_area_level_2',
              'administrative_area_level_3',
            ],
            language: 'en-US',
            region: 'us',
            ...this.config().searchAutocompleteRequest,
            input: searchTerm,
          };
          const options =
            google.maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions(
              request
            ).then((response) =>
              // a suggestion without a place prediction used to fail the whole search; it has no text to show
              response.suggestions.flatMap((suggestion) =>
                suggestion.placePrediction
                  ? [
                      {
                        value: suggestion,
                        label: suggestion.placePrediction.text.text,
                      },
                    ]
                  : []
              )
            );
          resolve(options);
        });
      }
      return [];
    },
  };

  inputCenter = this.locationControl.valueChanges.pipe(
    filter(
      (value): value is google.maps.places.AutocompleteSuggestion =>
        !!value && typeof value !== 'string'
    ),
    switchMap((value) => {
      // the search only offers suggestions that have a place prediction
      const placePrediction = value.placePrediction;
      if (!placePrediction) return EMPTY;
      const request: google.maps.GeocoderRequest = {
        address: placePrediction.text.text,
      };
      return this.geoCoder.geocode(request);
    }),
    map((res) => {
      const { geometry } = res.results?.[0] || {};
      const { location } = geometry || {};
      const center = location?.toJSON();
      return center;
    }),
    // the config input is never set while fields initialize, so this always started with undefined (mapCenter falls
    // back to config().center); reading the required input here would throw
    startWith(undefined)
  );

  /**
   * The center of the place last searched for while the map is open, or undefined before a search or when a
   * search finds no place. Each opening creates a new map, and the search is subscribed only while it is open,
   * so a reopened map starts from the configured center as it did when the template subscribed to the search.
   */
  private readonly searchedCenter = toSignal(
    toObservable(this.mapOpen).pipe(
      switchMap((open) => (open ? this.inputCenter : of(undefined)))
    )
  );

  /** The last center defined since the map opened: the searched place, else the configured center */
  private readonly lastDefinedCenter = linkedSignal<
    { open: boolean; center: MapCenter | undefined },
    MapCenter | undefined
  >({
    source: () => ({
      open: this.mapOpen(),
      center: this.searchedCenter() || this.config().center,
    }),
    computation: ({ open, center }, previous) =>
      center ?? (previous?.source.open === open ? previous.value : undefined),
  });

  /**
   * The center bound to the map. GoogleMap's `center` input doesn't accept undefined, and it ignores an
   * undefined center anyway: on change it keeps the current center, and on init it falls back to
   * `options.center`, then its default. So this binds the last defined center, starting from that fallback
   * (`mapOptions()` already carries GoogleMap's default options when none are configured).
   */
  readonly mapCenter = computed<MapCenter>(
    () =>
      this.lastDefinedCenter() ??
      (this.mapOptions().center || GOOGLE_MAP_DEFAULT_CENTER)
  );

  currentMap = new BehaviorSubject<GoogleMap | null>(null);

  displayValue = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) =>
        control ? control.valueChanges.pipe(startWith(control.value)) : of('')
      ),
      map((value) => this.getDisplay(value))
    )
  );

  /**
   * The markers loaded for the map, partitioned once per emission. Skipped markers are warned about once per
   * distinct set (see warnSkippedMarkers), not each time a signal reading them re-evaluates
   */
  private readonly loadedMarkers = toSignal(
    this.currentMap.pipe(
      debounceTime(500),
      switchMap((map) => {
        // markers is declared to receive the map, so it is called once the map has initialized
        return (map && this.config().markers?.(map, this.group())) || of([]);
      }),
      map(partitionMarkers),
      warnSkippedMarkers()
    )
  );

  /** All the loaded markers, including any skipped for having no position */
  readonly currentMarkers = computed(() => this.loadedMarkers()?.markers);

  /** The loaded markers that have a position, each paired with it (see partitionMarkers) */
  readonly positionedMarkers = computed(
    () => this.loadedMarkers()?.positioned ?? []
  );

  /**
   * `mapInitialized` emits the native `google.maps.Map`, but `markers`/`onMove` are typed to receive the
   * `GoogleMap` component, so the template passes its `#map` ref instead.
   */
  onMapInit(map: GoogleMap) {
    this.currentMap.next(map);
  }

  onMarkerClick(clickedMarker: MapMarker) {
    const clickedPosition = clickedMarker.getPosition();
    if (!clickedPosition) return;
    // A simple title match is less prone to float precision issues than position
    // the markers have loaded, as one was clicked
    const originalMarker = this.currentMarkers()?.find(
      (m) => m.title === clickedMarker.getTitle()
    );

    if (originalMarker) {
      this.selectedMarker.set(originalMarker);
      // the info window is in the open map, which the clicked marker is in
      this.infoWindow()?.open(clickedMarker);
    }
  }

  selectMarker(marker: TftMapMarker) {
    const valueToSet = marker.value || marker.title;
    this.control()?.setValue(valueToSet);
    this.closeMap();
    this.infoWindow()?.close();
  }

  onMove(map: GoogleMap, group: FormGroup) {
    this.config()?.onMove?.(map, group);
    this.currentMap.next(map);
  }

  openMap() {
    this.mapOpen.set(true);
  }

  closeMap() {
    this.mapOpen.set(false);
  }

  getDisplay(value: unknown): string {
    if (typeof value !== 'object' || value === null) {
      return value == null ? '' : String(value);
    }
    const record = value as Record<string, unknown>;
    const displayKey = this.config()?.valueDisplayKey;
    if (displayKey && record[displayKey]) {
      return String(record[displayKey]);
    }
    // Attempt to find a sensible display property
    return String(record['name'] || record['title'] || 'Selected Location');
  }
}
