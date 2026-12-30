import { useI18n } from 'vue-i18n';
import { intlLocale } from '../../i18n/locale.ts';

const TENTHS = 10;

export function useDew() {
    const { t } = useI18n();
    const number = new Intl.NumberFormat(intlLocale());
    const tenths = new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 });
    const hundredths = new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 2 });

    return {
        number: (value: number) => number.format(value),
        dew: (value: number) => t('greenhouse.amount', { n: number.format(value) }, value),
        decimal: (value: number) => tenths.format(value),
        precise: (value: number) => hundredths.format(value),
        yieldOf: (yieldTenths: number) => tenths.format(yieldTenths / TENTHS),
    };
}
