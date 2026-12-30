<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { parseDate, type DateValue } from '@internationalized/date';
import { CalendarDays, ChevronLeft, ChevronRight, X } from '../../icons.ts';
import {
    DatePickerCalendar, DatePickerCell, DatePickerCellTrigger, DatePickerContent, DatePickerField, DatePickerGrid,
    DatePickerGridBody, DatePickerGridHead, DatePickerGridRow, DatePickerHeadCell, DatePickerHeader, DatePickerHeading,
    DatePickerInput, DatePickerNext, DatePickerPrev, DatePickerRoot, DatePickerTrigger,
} from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { useDates } from '../../../application/useDates.ts';

const { t } = useI18n();
const { today } = useDates();
const model = defineModel<string | null>({ default: null });
const open = ref(false);

async function clear({ currentTarget }: Event) {
    const field = (currentTarget as HTMLElement).parentElement;
    model.value = null;
    await nextTick();
    field?.querySelector<HTMLElement>('.date-field__segment')?.focus();
}

const date = computed({
    get: () => (model.value ? parseDate(model.value) : undefined),
    set: (value: DateValue | undefined) => { model.value = value ? value.toString().slice(0, 10) : null; },
});
</script>

<template>
    <DatePickerRoot v-bind="date ? { modelValue: date } : {}" v-model:open="open" @update:model-value="date = $event" prevent-deselect :default-placeholder="date ?? parseDate(today)" granularity="day" :week-starts-on="1" fixed-weeks>
        <DatePickerField v-slot="{ segments }" class="control date-field">
            <template v-for="item in segments" :key="item.part">
                <DatePickerInput v-if="item.part === 'literal'" :part="item.part" class="date-field__literal">{{ item.value }}</DatePickerInput>
                <DatePickerInput v-else :part="item.part" class="date-field__segment">{{ item.value }}</DatePickerInput>
            </template>
            <button v-if="model" type="button" class="date-field__clear" :aria-label="t('ui.date.clear')" @click="clear"><X size="0.875rem" aria-hidden="true" /></button>
            <DatePickerTrigger class="date-field__trigger" :aria-label="t('ui.date.open')"><CalendarDays size="1rem" aria-hidden="true" /></DatePickerTrigger>
        </DatePickerField>
        <DatePickerContent class="popover popover--bounded date-field__content" :side-offset="4" :collision-padding="8" prioritize-position align="start" @focusin="$event.target.matches(':focus-visible') && $event.target.scrollIntoView({ block: 'nearest' })">
            <DatePickerCalendar v-slot="{ weekDays, grid }">
                <DatePickerHeader class="calendar__header">
                    <DatePickerPrev class="calendar__nav" :aria-label="t('ui.date.previousMonth')"><ChevronLeft size="1rem" aria-hidden="true" /></DatePickerPrev>
                    <DatePickerHeading class="calendar__heading" />
                    <DatePickerNext class="calendar__nav" :aria-label="t('ui.date.nextMonth')"><ChevronRight size="1rem" aria-hidden="true" /></DatePickerNext>
                </DatePickerHeader>
                <DatePickerGrid v-for="month in grid" :key="month.value.toString()" class="calendar__grid">
                    <DatePickerGridHead>
                        <DatePickerGridRow><DatePickerHeadCell v-for="day in weekDays" :key="day" class="calendar__head-cell">{{ day }}</DatePickerHeadCell></DatePickerGridRow>
                    </DatePickerGridHead>
                    <DatePickerGridBody>
                        <DatePickerGridRow v-for="(week, index) in month.rows" :key="index">
                            <DatePickerCell v-for="day in week" :key="day.toString()" :date="day" class="calendar__cell">
                                <DatePickerCellTrigger :day="day" :month="month.value" class="calendar__day" :data-today="day.toString() === today ? '' : undefined" @click="open = false" @keydown.enter.exact="open = false" @keydown.space.exact="open = false" />
                            </DatePickerCell>
                        </DatePickerGridRow>
                    </DatePickerGridBody>
                </DatePickerGrid>
            </DatePickerCalendar>
        </DatePickerContent>
    </DatePickerRoot>
</template>

