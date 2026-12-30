import { BrandAssetUploader } from '@components/admin/BrandAssetUploader.js';
import { StandaloneMetafieldCard } from '@components/admin/metafield/StandaloneMetafieldCard.js';
import { SettingMenu } from '@components/admin/SettingMenu.js';
import Spinner from '@components/admin/Spinner.js';
import Area from '@components/common/Area.js';
import { EmailField } from '@components/common/form/EmailField.js';
import { Form, useFormContext } from '@components/common/form/Form.js';
import { InputField } from '@components/common/form/InputField.js';
import { NumberField } from '@components/common/form/NumberField.js';
import { ReactSelectField } from '@components/common/form/ReactSelectField.js';
import { SelectField } from '@components/common/form/SelectField.js';
import { TelField } from '@components/common/form/TelField.js';
import { TextareaField } from '@components/common/form/TextareaField.js';
import { ToggleField } from '@components/common/form/ToggleField.js';
import { Button } from '@components/common/ui/Button.js';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@components/common/ui/Card.js';
import { Item } from '@components/common/ui/Item.js';
import { Skeleton } from '@components/common/ui/Skeleton.js';
import { toast } from '@components/common/ui/Sonner.js';
import { LANGUAGES } from '@evershop/evershop/lib/locale/languages';
import { _ } from '@evershop/evershop/lib/locale/translate/_';
import React, { useEffect } from 'react';
import { useQuery } from 'urql';
import {
  googleAdsIdSaveError,
  googleAdsLabelSaveError
} from '../../../services/googleAdsTag.js';
import { gtmContainerSaveError } from '../../../services/googleTagManager.js';
import { tidioPublicKeySaveError } from '../../../services/tidioChat.js';
import { storeWhatsappSaveError } from '../../../services/storeWhatsapp.js';

function ShopCustomFields({
  setting
}: {
  setting?: {
    metaData?: Record<string, unknown>;
    shopMetafieldsApi?: string;
  } | null;
}): React.ReactElement | null {
  // Store-wide custom fields. Rendered as a sibling card BELOW the store-settings
  // form (same `content` area, higher sortOrder) so its own form doesn't nest
  // inside the settings form. Values live in the `metafield_shop` singleton.
  if (!setting?.shopMetafieldsApi) return null;
  return (
    <StandaloneMetafieldCard
      ownerType="shop"
      values={setting.metaData}
      saveUrl={setting.shopMetafieldsApi}
    />
  );
}

const RegionsQuery = `
  query StoreRegions($country: String!) {
    regions(country: $country) {
      key
      name
    }
    addressConfigWarnings {
      kind
      source
      key
      keyName
      mergedInto {
        key
        name
      }
    }
  }
`;

const CountriesQuery = `
  query StoreCountries {
    countries(scope: ALL) {
      code
      name
    }
  }
`;

// Pinned to the `Weight.unit` / `Dimension.unit` vocabularies (see oms/types/carrier.ts and
// the createShipment normalizer). These are display labels only — stored weights/dimensions
// are unit-less numbers, so changing the unit relabels existing data, it does not convert it.
const WEIGHT_UNITS = [
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'g', label: 'Gram (g)' },
  { value: 'lb', label: 'Pound (lb)' },
  { value: 'oz', label: 'Ounce (oz)' }
];

const DIMENSION_UNITS = [
  { value: 'cm', label: 'Centimetre (cm)' },
  { value: 'mm', label: 'Millimetre (mm)' },
  { value: 'in', label: 'Inch (in)' }
];

interface RegionOption {
  key: string;
  name: string;
}

interface RetiredWarning {
  kind: string;
  source: string;
  key?: string | null;
  keyName?: string | null;
  mergedInto?: { key: string; name: string } | null;
}

/**
 * The store's administrative area, from `regions(country)` (Address Format
 * Registry). The stored key is kept even when a data refresh retired it: the
 * option stays, marked "(retired)", with the successor named in the helper
 * text (`addressConfigWarnings`, source `store_address`). Countries without
 * enumerated regions render nothing and keep whatever is stored.
 */
const StoreRegion: React.FC<{
  selectedCountry: string;
  selectedRegion: string;
  fieldName?: string;
}> = ({ selectedCountry = 'US', selectedRegion, fieldName = 'storeProvince' }) => {
  const { setValue } = useFormContext();

  const [result] = useQuery({
    query: RegionsQuery,
    variables: { country: selectedCountry },
    pause: !selectedCountry
  });
  const { data, fetching, error } = result;
  const regions: RegionOption[] = data?.regions ?? [];
  const retired: RetiredWarning | undefined = (
    data?.addressConfigWarnings ?? []
  ).find(
    (w: RetiredWarning) =>
      w.kind === 'RETIRED_REGION' &&
      w.source === 'store_address' &&
      w.key === selectedRegion
  );
  useEffect(() => {
    if (fetching || !data) return;
    if (
      regions.length > 0 &&
      !retired &&
      regions.every((r) => r.key !== selectedRegion)
    ) {
      setValue(fieldName, '');
    }
  }, [selectedCountry, fetching]);
  if (fetching)
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="w-1/2 h-5 rounded-md" />
        <Skeleton className="w-full h-9 rounded-md" />
      </div>
    );
  if (error) {
    return <p className="text-destructive">{error.message}</p>;
  }
  if (!regions.length && !retired) {
    return null;
  }
  const options = regions.map((r) => ({ value: r.key, label: r.name }));
  if (retired) {
    options.unshift({
      value: selectedRegion,
      label: `${retired.keyName ?? selectedRegion} (${_('retired')})`
    });
  }

  return (
    <div>
      <SelectField
        id="storeProvince"
        defaultValue={selectedRegion}
        name={fieldName}
        label={_('Region')}
        placeholder={_('Region')}
        required
        options={options}
        helperText={
          retired?.mergedInto
            ? _('This region was retired; its successor is ${name}.', {
                name: retired.mergedInto.name
              })
            : undefined
        }
      />
    </div>
  );
};

const Country: React.FC<{
  selectedCountry: string;
  setSelectedCountry: (country: string) => void;
  fieldName?: string;
}> = ({ selectedCountry, setSelectedCountry, fieldName = 'storeCountry' }) => {
  const onChange = (value: string) => {
    setSelectedCountry(value);
  };
  const [result] = useQuery({ query: CountriesQuery });

  const { data, fetching, error } = result;

  if (fetching)
    return (
      <Item variant={'outline'}>
        <Spinner width={'2rem'} height={'2rem'} />
      </Item>
    );
  if (error) {
    return <p className="text-destructive">{error.message}</p>;
  }

  return (
    <div style={{ marginTop: '1rem' }}>
      <SelectField
        defaultValue={selectedCountry}
        name={fieldName}
        label={_('Country')}
        placeholder={_('Country')}
        onChange={onChange}
        required
        options={data.countries.map((c) => ({ value: c.code, label: c.name }))}
      />
    </div>
  );
};

/** Display name for a locale code in a target language; `undefined` if unresolved. */
function displayName(inLocale: string, code: string): string | undefined {
  try {
    const name = new Intl.DisplayNames([inLocale], { type: 'language' }).of(
      code
    );
    // Intl echoes the input code back when it can't resolve a name — treat that
    // as "unknown" so callers can fall back to the curated English label.
    return name && name.toLowerCase() !== code.toLowerCase() ? name : undefined;
  } catch {
    return undefined;
  }
}

const LanguageSettings: React.FC<{
  storeLanguage: string;
  storeLanguages: string[];
  adminLanguage: string;
}> = ({ storeLanguage, storeLanguages, adminLanguage }) => {
  // Offer every ISO 639-1 language, not just those that ship a translation
  // folder. A language without a folder simply falls back to English strings
  // until one is added (saveSetting warns, it does not block).
  const options = React.useMemo(
    () =>
      LANGUAGES.map(({ value, text }) => {
        // Clean English name via Intl (e.g. "Greek" not "Greek, Modern (1453-)"),
        // with the curated ISO label as fallback; append the native autonym when
        // it differs, e.g. "Vietnamese (Tiếng Việt)".
        const english = displayName('en', value) ?? text;
        const native = displayName(value, value);
        const showNative =
          !!native && native.toLowerCase() !== english.toLowerCase();
        return {
          value,
          label: showNative ? `${english} (${native})` : english
        };
      }).sort((a, b) => a.label.localeCompare(b.label)),
    []
  );
  // "Additional languages" never lists the default — it's always included implicitly
  // (enabled set = default + additional), so offering it here would be confusing.
  const additionalOptions = options.filter((o) => o.value !== storeLanguage);
  return (
    <CardContent className="pt-3 border-t border-border">
      <CardTitle>{_('Languages')}</CardTitle>
      <div className="space-y-3 mt-5">
        <SelectField
          name="storeLanguage"
          label={_('Default language')}
          defaultValue={storeLanguage}
          required
          options={options}
          helperText={_(
            "The storefront's primary language. Pages in this language have no URL prefix."
          )}
        />
        {/* <ReactSelectField
          name="storeLanguages"
          label={_('Additional languages')}
          isMulti
          defaultValue={storeLanguages}
          options={additionalOptions}
          helperText={_(
            "Extra languages shoppers can switch to, on top of the default. The default language is always available — you don't add it here."
          )}
        /> */}
        <SelectField
          name="adminLanguage"
          label={_('Admin panel language')}
          defaultValue={adminLanguage}
          required
          options={options}
          helperText={_(
            'The language of the admin panel, independent of the storefront.'
          )}
        />
      </div>
    </CardContent>
  );
};

const StorePhoneNumber: React.FC<{ storePhoneNumber: string }> = ({
  storePhoneNumber
}) => {
  return (
    <div>
      <TelField
        name="storePhoneNumber"
        label={_('Store Phone Number')}
        placeholder={_('Store Phone Number')}
        defaultValue={storePhoneNumber}
      />
    </div>
  );
};

const StoreWhatsapp: React.FC<{ storeWhatsapp?: string | null }> = ({
  storeWhatsapp
}) => {
  return (
    <InputField
      name="storeWhatsapp"
      label={_('WhatsApp Business number')}
      placeholder="919876543210"
      defaultValue={storeWhatsapp ?? ''}
      helperText={_(
        'Country code plus the number, for example 919876543210. The storefront icon opens this chat in a new window. Leave empty to hide the icon.'
      )}
      validation={{
        validate: (value) => storeWhatsappSaveError(value) ?? true
      }}
    />
  );
};

const StoreTidio: React.FC<{ tidioPublicKey?: string | null }> = ({
  tidioPublicKey
}) => {
  return (
    <InputField
      name="tidioPublicKey"
      label={_('Tidio public key')}
      placeholder="lxge8erzltppjlnq2pragaip2sfqax30"
      defaultValue={tidioPublicKey ?? ''}
      helperText={_(
        'The key in the Tidio snippet, code.tidio.co/YOUR_KEY.js. Leave empty to hide the chat. The greeting and channels are managed in the Tidio dashboard.'
      )}
      validation={{
        validate: (value) => tidioPublicKeySaveError(value) ?? true
      }}
    />
  );
};

const StoreEmail: React.FC<{ storeEmail: string }> = ({ storeEmail }) => {
  return (
    <div>
      <EmailField
        name="storeEmail"
        label={_('Store Email')}
        placeholder={_('Store Email')}
        defaultValue={storeEmail}
      />
    </div>
  );
};

interface CodeName {
  code: string;
  name: string;
}

interface StoreSettingProps {
  saveSettingApi: string;
  timezones: CodeName[];
  currencies: CodeName[];
  setting: {
    storeName: string;
    storeDescription: string;
    storeLanguage: string;
    storeLanguages: string[];
    adminLanguage: string;
    storeTimeZone: string;
    storePhoneNumber: string;
    storeWhatsapp?: string | null;
    tidioPublicKey?: string | null;
    storeEmail: string;
    storeCountry: string;
    storeAddress: string;
    storeCity: string;
    storeProvince: string;
    storePostalCode: string;
    metaData?: Record<string, unknown>;
    storeCurrency?: string;
    exchangeRateUsd?: string;
    exchangeRateEur?: string;
    exchangeRateAud?: string;
    exchangeRateGbp?: string;
    defaultExportMargin?: string;
    defaultPrintFee?: string;
    designerCommissionRate?: string;
    designerHoldDays?: string;
    designerMinPayout?: string;
    weightUnit?: string;
    dimensionUnit?: string;
    shopMetafieldsApi?: string;
    logo?: string;
    logoWidth?: string;
    logoHeight?: string;
    favicon?: string;
    socialSharingImage?: string;
    gaMeasurementId?: string;
    googleAdsId?: string;
    googleAdsConversionLabel?: string;
    gtmContainerId?: string | null;
    allowGuestCheckout?: boolean;
    nazarBattuVisible?: boolean;
    nazarBattuSvg?: string | null;
  };
}

export default function StoreSetting({
  saveSettingApi,
  timezones,
  currencies,
  setting: {
    storeName,
    storeDescription,
    storeLanguage,
    storeLanguages,
    adminLanguage,
    storeTimeZone,
    storePhoneNumber,
    storeWhatsapp,
    tidioPublicKey,
    storeEmail,
    storeCountry,
    storeAddress,
    storeCity,
    storeProvince,
    storePostalCode,
    metaData,
    storeCurrency,
    exchangeRateUsd,
    exchangeRateEur,
    exchangeRateAud,
    exchangeRateGbp,
    defaultExportMargin,
    defaultPrintFee,
    designerCommissionRate,
    designerHoldDays,
    designerMinPayout,
    weightUnit,
    dimensionUnit,
    shopMetafieldsApi,
    logo,
    logoWidth,
    logoHeight,
    favicon,
    socialSharingImage,
    gaMeasurementId,
    googleAdsId,
    googleAdsConversionLabel,
    gtmContainerId,
    allowGuestCheckout,
    nazarBattuVisible,
    nazarBattuSvg
  }
}: StoreSettingProps) {
  const [selectedCountry, setSelectedCountry] = React.useState(() => {
    const country = storeCountry;
    if (!country) {
      return 'US';
    } else {
      return country;
    }
  });

  // The save succeeded; surface any non-blocking warnings (e.g. an enabled language with
  // no translations yet) alongside the success toast. Defining onSuccess overrides the
  // Form's default success toast, so we raise it here.
  const onSuccess = (result: { warnings?: string[] }) => {
    toast.success(_('Saved successfully!'));
    (result?.warnings ?? []).forEach((message) => toast.warning(message));
  };

  return (
    <div className="main-content-inner">
      <div className="grid grid-cols-6 gap-x-5 grid-flow-row ">
        <div className="col-span-2">
          <SettingMenu />
        </div>
        <div className="col-span-4">
          <Form
            method="POST"
            id="storeSetting"
            action={saveSettingApi}
            onSuccess={onSuccess}
            submitBtn={false}
          >
            <Card>
              <CardHeader>
                <CardTitle>{_('Store Settings')}</CardTitle>
                <CardDescription>
                  {_('Configure your store information')}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Area
                  id="storeInfoSetting"
                  className="space-y-3"
                  coreComponents={[
                    {
                      component: {
                        default: (
                          <InputField
                            name="storeName"
                            label={_('Store Name')}
                            required
                            placeholder={_('Store Name')}
                            defaultValue={storeName}
                          />
                        )
                      },
                      sortOrder: 10
                    },
                    {
                      component: {
                        default: (
                          <TextareaField
                            name="storeDescription"
                            label={_('Store Description')}
                            placeholder={_('Store Description')}
                            defaultValue={storeDescription}
                            required
                          />
                        )
                      },
                      sortOrder: 20
                    }
                  ]}
                />
              </CardContent>
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Contact Information')}</CardTitle>
                <Area
                  id="storeContactSetting"
                  coreComponents={[
                    {
                      component: {
                        default: StorePhoneNumber
                      },
                      props: {
                        storePhoneNumber
                      },
                      sortOrder: 10
                    },
                    {
                      component: {
                        default: StoreEmail
                      },
                      props: {
                        storeEmail
                      },
                      sortOrder: 20
                    },
                    {
                      component: {
                        default: StoreWhatsapp
                      },
                      props: {
                        storeWhatsapp
                      },
                      sortOrder: 30
                    },
                    {
                      component: {
                        default: StoreTidio
                      },
                      props: {
                        tidioPublicKey
                      },
                      sortOrder: 40
                    }
                  ]}
                  className="grid grid-cols-2 gap-5 mt-5"
                />
              </CardContent>
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Address')}</CardTitle>
                <div className="space-y-3">
                  <Country
                    selectedCountry={storeCountry}
                    setSelectedCountry={setSelectedCountry}
                  />
                  <InputField
                    name="storeAddress"
                    label={_('Address')}
                    defaultValue={storeAddress}
                    placeholder={_('Store Address')}
                  />
                </div>
                <div className="grid grid-cols-3 gap-5 mt-5">
                  <div>
                    <InputField
                      name="storeCity"
                      label={_('City')}
                      defaultValue={storeCity}
                      placeholder={_('City')}
                    />
                  </div>
                  <StoreRegion
                    selectedRegion={storeProvince}
                    selectedCountry={selectedCountry}
                  />
                  <div>
                    <InputField
                      name="storePostalCode"
                      label={_('Postal Code')}
                      defaultValue={storePostalCode}
                      placeholder={_('Postal Code')}
                    />
                  </div>
                </div>
              </CardContent>
              <LanguageSettings
                storeLanguage={storeLanguage}
                storeLanguages={storeLanguages}
                adminLanguage={adminLanguage}
              />
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Regional & Units')}</CardTitle>
                <div className="grid grid-cols-2 gap-5 mt-5">
                  <SelectField
                    name="storeCurrency"
                    label={_('Currency')}
                    defaultValue={storeCurrency}
                    required
                    options={currencies.map((c) => ({
                      value: c.code,
                      label: `${c.name} (${c.code})`
                    }))}
                    helperText={_(
                      'Default currency for new carts and price display. Existing orders keep their own currency.'
                    )}
                  />
                  <SelectField
                    name="storeTimeZone"
                    label={_('Timezone')}
                    defaultValue={storeTimeZone}
                    required
                    options={timezones.map((t) => ({
                      value: t.code,
                      label: t.name
                    }))}
                    helperText={_(
                      'Timezone used to display dates in the store.'
                    )}
                  />
                  <SelectField
                    name="weightUnit"
                    label={_('Weight unit')}
                    defaultValue={weightUnit}
                    required
                    options={WEIGHT_UNITS}
                  />
                  <SelectField
                    name="dimensionUnit"
                    label={_('Dimension unit')}
                    defaultValue={dimensionUnit}
                    required
                    options={DIMENSION_UNITS}
                  />
                </div>
              </CardContent>
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Exchange rates')}</CardTitle>
                <CardDescription>
                  {_(
                    'Product prices are the India price, in rupees. These are how many rupees buy one unit of each currency. The export margin is added before that division, and only outside India. A fabric can set its own margin.'
                  )}
                </CardDescription>
                <div className="grid grid-cols-2 gap-5 mt-5">
                  <NumberField
                    name="exchangeRateUsd"
                    label={_('INR per 1 USD')}
                    defaultValue={exchangeRateUsd ? Number(exchangeRateUsd) : undefined}
                    min={0.0001}
                    step={0.0001}
                    required
                  />
                  <NumberField
                    name="exchangeRateEur"
                    label={_('INR per 1 EUR')}
                    defaultValue={exchangeRateEur ? Number(exchangeRateEur) : undefined}
                    min={0.0001}
                    step={0.0001}
                    required
                  />
                  <NumberField
                    name="exchangeRateAud"
                    label={_('INR per 1 AUD')}
                    defaultValue={exchangeRateAud ? Number(exchangeRateAud) : undefined}
                    min={0.0001}
                    step={0.0001}
                    required
                  />
                  <NumberField
                    name="exchangeRateGbp"
                    label={_('INR per 1 GBP')}
                    defaultValue={exchangeRateGbp ? Number(exchangeRateGbp) : undefined}
                    min={0.0001}
                    step={0.0001}
                    required
                  />
                  <NumberField
                    name="defaultExportMargin"
                    label={_('Default export margin %')}
                    defaultValue={
                      defaultExportMargin ? Number(defaultExportMargin) : undefined
                    }
                    min={0}
                    step={0.01}
                    required
                    helperText={_(
                      'Used when a fabric margin is left blank. Accessories add a margin only when one is set on that product.'
                    )}
                    wrapperClassName="col-span-2"
                  />
                  <NumberField
                    name="defaultPrintFee"
                    label={_('Default printing fee')}
                    defaultValue={
                      defaultPrintFee ? Number(defaultPrintFee) : undefined
                    }
                    min={0}
                    step={0.01}
                    required
                    helperText={_(
                      'Rupees added to each printed unit when a fabric fee is left blank. A fee set on the product is used instead.'
                    )}
                    wrapperClassName="col-span-2"
                  />
                </div>
              </CardContent>
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Designer commission')}</CardTitle>
                <CardDescription>
                  {_(
                    'Store-wide defaults for designer payouts. A designer can still get their own rate on the Designers page; leave that blank to use this default.'
                  )}
                </CardDescription>
                <div className="grid grid-cols-2 gap-5 mt-5">
                  <NumberField
                    name="designerCommissionRate"
                    label={_('Default commission %')}
                    defaultValue={
                      designerCommissionRate
                        ? Number(designerCommissionRate)
                        : undefined
                    }
                    min={0}
                    max={50}
                    step={0.01}
                    required
                    helperText={_(
                      'Percent of the design print line paid to the designer. Between 0 and 50.'
                    )}
                  />
                  <NumberField
                    name="designerHoldDays"
                    label={_('Hold days')}
                    defaultValue={
                      designerHoldDays ? Number(designerHoldDays) : undefined
                    }
                    min={0}
                    max={365}
                    step={1}
                    required
                    helperText={_(
                      'Days after delivery before commission becomes available for payout.'
                    )}
                  />
                  <NumberField
                    name="designerMinPayout"
                    label={_('Minimum payout (INR)')}
                    defaultValue={
                      designerMinPayout ? Number(designerMinPayout) : undefined
                    }
                    min={0}
                    step={1}
                    required
                    helperText={_(
                      'Available balance needed before a designer can be paid out.'
                    )}
                    wrapperClassName="col-span-2"
                  />
                </div>
              </CardContent>
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Branding')}</CardTitle>
                <CardDescription>
                  {_(
                    'Your logo, favicon, and the image shown when your store is shared on social media.'
                  )}
                </CardDescription>
                <div className="space-y-8 mt-5">
                  <div>
                    <div className="font-medium mb-1">{_('Logo')}</div>
                    <p className="text-sm text-muted-foreground mb-3">
                      {_(
                        'Shown in the storefront header. Use a high-resolution PNG with a transparent background — it is scaled to fit your theme automatically and served as optimized WebP.'
                      )}
                    </p>
                    <BrandAssetUploader
                      name="logo"
                      defaultValue={logo}
                      previewType="logo"
                      widthName="logoWidth"
                      heightName="logoHeight"
                      defaultWidth={logoWidth}
                      defaultHeight={logoHeight}
                    />
                  </div>
                  <div>
                    <div className="font-medium mb-1">{_('Nazar battu')}</div>
                    <p className="text-sm text-muted-foreground mb-3">
                      {_(
                        'A small charm on a thread under the logo, on the left of the navigation bar. Clicking it makes the charm bounce.'
                      )}
                    </p>
                    <ToggleField
                      name="nazarBattuVisible"
                      label={_('Show on the storefront')}
                      defaultValue={nazarBattuVisible !== false}
                    />
                    <TextareaField
                      name="nazarBattuSvg"
                      label={_('Replacement SVG')}
                      rows={4}
                      maxLength={2048}
                      placeholder={'<svg viewBox="0 0 48 48">...</svg>'}
                      defaultValue={nazarBattuSvg || ''}
                      helperText={_(
                        'Leave empty to keep the built-in charm. A replacement is one SVG under 2 KB, made of basic shapes only.'
                      )}
                      wrapperClassName="mt-4"
                    />
                  </div>
                  <div>
                    <div className="font-medium mb-1">{_('Favicon')}</div>
                    <p className="text-sm text-muted-foreground mb-3">
                      {_(
                        'The small icon in browser tabs. Upload a square PNG of at least 512×512px — the 16/32px icons and the 180px Apple touch icon are generated automatically.'
                      )}
                    </p>
                    <BrandAssetUploader
                      name="favicon"
                      defaultValue={favicon}
                      previewType="favicon"
                    />
                  </div>
                  <div>
                    <div className="font-medium mb-1">
                      {_('Social sharing image')}
                    </div>
                    <p className="text-sm text-muted-foreground mb-3">
                      {_(
                        'The preview shown when a page is shared on social media (Open Graph / Twitter). Recommended 1200×630px (1.91:1), PNG or JPG.'
                      )}
                    </p>
                    <BrandAssetUploader
                      name="socialSharingImage"
                      defaultValue={socialSharingImage}
                      previewType="social"
                    />
                  </div>
                </div>
              </CardContent>
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Analytics')}</CardTitle>
                <div className="mt-5 space-y-3">
                  <InputField
                    name="gaMeasurementId"
                    label={_('Google Analytics 4 Measurement ID')}
                    placeholder="G-XXXXXXXXXX"
                    defaultValue={gaMeasurementId}
                    helperText={_(
                      'Found in Google Analytics under Admin → Data Streams → your web stream. Leave empty to disable tracking.'
                    )}
                    validation={{
                      pattern: {
                        value: /^G-[A-Z0-9]+$/i,
                        message: _(
                          'Enter a valid GA4 Measurement ID, e.g. G-XXXXXXXXXX'
                        )
                      }
                    }}
                  />
                  <InputField
                    name="googleAdsId"
                    label={_('Google Ads ID')}
                    placeholder="AW-12345678901"
                    defaultValue={googleAdsId}
                    helperText={_(
                      'The AW- id from Google Ads. Leave empty to disable the Ads tag on the storefront.'
                    )}
                    validation={{
                      validate: (value) => googleAdsIdSaveError(value) ?? true
                    }}
                  />
                  <InputField
                    name="googleAdsConversionLabel"
                    label={_('Google Ads conversion label')}
                    placeholder="1V3KCKysjckdENXI6p5F"
                    defaultValue={googleAdsConversionLabel}
                    helperText={_(
                      'The part after the slash in the Ads conversion snippet. Sent once on the order confirmation page with that order’s total and currency. Leave empty to disable.'
                    )}
                    validation={{
                      validate: (value) => googleAdsLabelSaveError(value) ?? true
                    }}
                  />
                  <InputField
                    name="gtmContainerId"
                    label={_('Google Tag Manager ID')}
                    placeholder="GTM-5L6ZH2HZ"
                    defaultValue={gtmContainerId ?? ''}
                    helperText={_(
                      'The GTM- container id. Loaded on every storefront page. Leave empty to disable. Analytics and Ads stay in their own fields.'
                    )}
                    validation={{
                      validate: (value) => gtmContainerSaveError(value) ?? true
                    }}
                  />
                </div>
              </CardContent>
              <CardContent className="pt-3 border-t border-border">
                <CardTitle>{_('Checkout')}</CardTitle>
                <div className="mt-4">
                  <ToggleField
                    name="allowGuestCheckout"
                    label={_('Allow guest checkout')}
                    defaultValue={allowGuestCheckout ?? true}
                    helperText={_(
                      'When enabled, shoppers can place an order without an account. When disabled, they must log in or register to check out.'
                    )}
                  />
                </div>
              </CardContent>
              <CardFooter>
                <div className="flex justify-end w-full">
                  <Button
                    type="submit"
                    className="btn btn-primary"
                    form="storeSetting"
                  >
                    {_('Save Settings')}
                  </Button>
                </div>
              </CardFooter>
            </Card>
          </Form>
          <div className="mt-6">
            <ShopCustomFields
              setting={{
                metaData,
                shopMetafieldsApi
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export const layout = {
  areaId: 'content',
  sortOrder: 10
};

export const query = `
  query Query {
    saveSettingApi: url(routeId: "saveSetting")
    timezones {
      code
      name
    }
    currencies {
      code
      name
    }
    setting {
      storeName
      storeDescription
      storeLanguage
      storeLanguages
      adminLanguage
      storeTimeZone
      storePhoneNumber
      storeWhatsapp
      tidioPublicKey
      storeEmail
      storeCountry
      storeAddress
      storeCity
      storeProvince
      storePostalCode
      metaData
      storeCurrency
      exchangeRateUsd
      exchangeRateEur
      exchangeRateAud
      exchangeRateGbp
      defaultExportMargin
      defaultPrintFee
      designerCommissionRate
      designerHoldDays
      designerMinPayout
      weightUnit
      dimensionUnit
      shopMetafieldsApi
      logo
      logoWidth
      logoHeight
      favicon
      socialSharingImage
      gaMeasurementId
      googleAdsId
      googleAdsConversionLabel
      gtmContainerId
      nazarBattuVisible
      nazarBattuSvg
      allowGuestCheckout
    }
  }
`;
