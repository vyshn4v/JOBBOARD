import { useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchLocationCities,
  fetchLocationCountries,
  fetchLocationStates
} from '../../api/locationsApi.js';
import type {
  LocationCityDto,
  LocationCountryDto,
  LocationStateDto
} from '../../types/index.js';
import { SearchableCombobox, type ComboboxOption } from './SearchableCombobox.js';

interface LocationPickerProps {
  idPrefix: string;
  legend?: string | undefined;
  value: string;
  onChange: (nextLocation: string) => void;
  compact?: boolean | undefined;
}

interface ParsedLocationParts {
  country: string;
  state: string;
  city: string;
}

function splitLocationString(
  rawValue: string,
  countries: LocationCountryDto[]
): ParsedLocationParts {
  const parts = rawValue
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return { country: '', state: '', city: '' };
  }
  if (parts.length === 1) {
    const single = parts[0] ?? '';
    const matchedCountry = findCountryMatch(single, countries);
    if (matchedCountry) {
      return { country: matchedCountry.name, state: '', city: '' };
    }
    return { country: '', state: '', city: single };
  }
  if (parts.length === 2) {
    return {
      country: parts[1] ?? '',
      state: '',
      city: parts[0] ?? ''
    };
  }
  return {
    country: parts[parts.length - 1] ?? '',
    state: parts[parts.length - 2] ?? '',
    city: parts.slice(0, -2).join(', ')
  };
}

function formatLocationValue(city: string, state: string, country: string): string {
  return [city, state, country]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(', ');
}

function findCountryMatch(
  input: string,
  countries: LocationCountryDto[]
): LocationCountryDto | undefined {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) {
    return undefined;
  }
  return countries.find(
    (country) =>
      country.name.toLowerCase() === trimmed || country.iso2.toLowerCase() === trimmed
  );
}

function findStateMatch(
  input: string,
  states: LocationStateDto[]
): LocationStateDto | undefined {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) {
    return undefined;
  }
  return states.find(
    (state) =>
      state.name.toLowerCase() === trimmed || state.iso2.toLowerCase() === trimmed
  );
}

export function LocationPicker({
  idPrefix,
  legend = 'Location',
  value,
  onChange,
  compact = false
}: LocationPickerProps) {
  const [countries, setCountries] = useState<LocationCountryDto[]>([]);
  const [states, setStates] = useState<LocationStateDto[]>([]);
  const [cities, setCities] = useState<LocationCityDto[]>([]);

  const [loadingCountries, setLoadingCountries] = useState(true);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);

  const [countryText, setCountryText] = useState('');
  const [stateText, setStateText] = useState('');
  const [cityText, setCityText] = useState('');
  const [countryIso2, setCountryIso2] = useState('');
  const [stateIso2, setStateIso2] = useState('');

  const lastEmittedRef = useRef<string | null>(null);
  const userEditedRef = useRef(false);
  const stateTextRef = useRef(stateText);
  stateTextRef.current = stateText;

  useEffect(() => {
    let cancelled = false;
    setLoadingCountries(true);
    fetchLocationCountries()
      .then((list) => {
        if (cancelled) {
          return;
        }
        setCountries(list);
        setCatalogUnavailable(false);
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogUnavailable(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingCountries(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (value === lastEmittedRef.current) {
      return;
    }
    userEditedRef.current = false;
    lastEmittedRef.current = value;
    const parsed = splitLocationString(value, countries);
    setCountryText(parsed.country);
    setStateText(parsed.state);
    setCityText(parsed.city);
    const matchedCountry = findCountryMatch(parsed.country, countries);
    setCountryIso2(matchedCountry?.iso2 ?? '');
    setStateIso2('');
  }, [value, countries]);

  useEffect(() => {
    if (userEditedRef.current || countries.length === 0) {
      return;
    }
    const parsed = splitLocationString(value, countries);
    if (parsed.country && !countryText) {
      setCountryText(parsed.country);
      setCityText(parsed.city);
    }
    const matchedCountry = findCountryMatch(parsed.country, countries);
    if (matchedCountry && matchedCountry.iso2 !== countryIso2) {
      setCountryIso2(matchedCountry.iso2);
    }
  }, [countries, value, countryText, countryIso2]);

  useEffect(() => {
    if (!countryIso2) {
      setStates([]);
      setStateIso2('');
      setLoadingStates(false);
      return;
    }

    let cancelled = false;
    setLoadingStates(true);
    fetchLocationStates(countryIso2)
      .then((list) => {
        if (cancelled) {
          return;
        }
        setStates(list);
        setCatalogUnavailable(false);

        if (!userEditedRef.current) {
          const parts = value
            .split(',')
            .map((part) => part.trim())
            .filter((part) => part.length > 0);
          if (parts.length === 2 && parts[0]) {
            const matchedState = findStateMatch(parts[0], list);
            if (matchedState) {
              setStateText(matchedState.name);
              setStateIso2(matchedState.iso2);
              setCityText('');
              return;
            }
          }
        }

        const matchedCurrent = findStateMatch(stateTextRef.current, list);
        setStateIso2(matchedCurrent?.iso2 ?? '');
      })
      .catch(() => {
        if (!cancelled) {
          setStates([]);
          setStateIso2('');
          setCatalogUnavailable(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingStates(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [countryIso2]);

  useEffect(() => {
    if (!countryIso2 || !stateIso2) {
      setCities([]);
      setLoadingCities(false);
      return;
    }

    let cancelled = false;
    setLoadingCities(true);
    fetchLocationCities(countryIso2, stateIso2)
      .then((list) => {
        if (!cancelled) {
          setCities(list);
          setCatalogUnavailable(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCities([]);
          setCatalogUnavailable(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingCities(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [countryIso2, stateIso2]);

  const emitChange = (nextCity: string, nextState: string, nextCountry: string) => {
    userEditedRef.current = true;
    const formatted = formatLocationValue(nextCity, nextState, nextCountry);
    lastEmittedRef.current = formatted;
    onChange(formatted);
  };

  const countryOptions = useMemo<ComboboxOption[]>(
    () => countries.map((c) => ({ value: c.iso2, label: c.name, hint: c.iso2 })),
    [countries]
  );

  const stateOptions = useMemo<ComboboxOption[]>(
    () => states.map((s) => ({ value: s.iso2, label: s.name, hint: s.iso2 })),
    [states]
  );

  const cityOptions = useMemo<ComboboxOption[]>(
    () => cities.map((c) => ({ value: c.name, label: c.name })),
    [cities]
  );

  const handleCountryInputChange = (nextText: string) => {
    const matched = findCountryMatch(nextText, countries);
    const nextIso = matched?.iso2 ?? '';
    if (nextIso && nextIso !== countryIso2) {
      setCountryText(nextText);
      setCountryIso2(nextIso);
      setStateText('');
      setStateIso2('');
      setCityText('');
      emitChange('', '', nextText);
      return;
    }
    if (!nextText.trim() && countryIso2) {
      setCountryText('');
      setCountryIso2('');
      setStateText('');
      setStateIso2('');
      setCityText('');
      emitChange('', '', '');
      return;
    }
    setCountryText(nextText);
    if (!matched) {
      setCountryIso2('');
      setStateIso2('');
    }
    emitChange(cityText, stateText, nextText);
  };

  const handleCountrySelect = (option: ComboboxOption) => {
    const changed = option.value !== countryIso2;
    setCountryText(option.label);
    setCountryIso2(option.value);
    if (changed) {
      setStateText('');
      setStateIso2('');
      setCityText('');
      emitChange('', '', option.label);
    } else {
      emitChange(cityText, stateText, option.label);
    }
  };

  const handleStateInputChange = (nextText: string) => {
    const matched = findStateMatch(nextText, states);
    const nextIso = matched?.iso2 ?? '';
    if (nextIso && nextIso !== stateIso2) {
      setStateText(nextText);
      setStateIso2(nextIso);
      setCityText('');
      emitChange('', nextText, countryText);
      return;
    }
    if (!nextText.trim() && stateIso2) {
      setStateText('');
      setStateIso2('');
      setCityText('');
      emitChange('', '', countryText);
      return;
    }
    setStateText(nextText);
    if (!matched) {
      setStateIso2('');
    }
    emitChange(cityText, nextText, countryText);
  };

  const handleStateSelect = (option: ComboboxOption) => {
    const changed = option.value !== stateIso2;
    setStateText(option.label);
    setStateIso2(option.value);
    if (changed) {
      setCityText('');
      emitChange('', option.label, countryText);
    } else {
      emitChange(cityText, option.label, countryText);
    }
  };

  const handleCityInputChange = (nextText: string) => {
    setCityText(nextText);
    emitChange(nextText, stateText, countryText);
  };

  const handleCitySelect = (option: ComboboxOption) => {
    setCityText(option.label);
    emitChange(option.label, stateText, countryText);
  };

  return (
    <fieldset className={`location-fieldset ${compact ? 'is-compact' : ''}`}>
      <legend className="location-legend">{legend}</legend>
      <div className="location-picker-grid">
        <SearchableCombobox
          id={`${idPrefix}-country`}
          name={`${idPrefix}Country`}
          label="Country"
          value={countryText}
          options={countryOptions}
          loading={loadingCountries}
          placeholder="Search country or type..."
          onInputChange={handleCountryInputChange}
          onOptionSelect={handleCountrySelect}
        />
        <SearchableCombobox
          id={`${idPrefix}-state`}
          name={`${idPrefix}State`}
          label="State"
          value={stateText}
          options={stateOptions}
          loading={loadingStates}
          placeholder={countryIso2 ? 'Search state or type...' : 'Type state or pick country'}
          onInputChange={handleStateInputChange}
          onOptionSelect={handleStateSelect}
        />
        <SearchableCombobox
          id={`${idPrefix}-city`}
          name={`${idPrefix}City`}
          label="City / Custom"
          value={cityText}
          options={cityOptions}
          loading={loadingCities}
          placeholder={stateIso2 ? 'Search city or Remote...' : 'e.g. Bengaluru / Remote'}
          onInputChange={handleCityInputChange}
          onOptionSelect={handleCitySelect}
        />
      </div>
      {catalogUnavailable ? (
        <span className="field-hint">
          Location suggestions are unavailable; custom text entry is active.
        </span>
      ) : null}
    </fieldset>
  );
}
