import AppIntents
import SwiftUI
import WidgetKit

extension NextTask {
    func reasonText(on today: String) -> Text? {
        switch reason {
        case "due":
            if let dueOn, dueOn < today, let day = Self.day(dueOn) {
                return Text("reason.wasDue \(day, format: .dateTime.day().month(.abbreviated))")
            }
            return Text("reason.dueToday")
        case "started": return Text("reason.started")
        case "do_first": return Text("reason.doFirst")
        case "schedule": return Text("reason.schedule")
        case "unsorted": return Text("reason.unsorted")
        case "delegate": return Text("reason.delegate")
        case "eliminate": return Text("reason.eliminate")
        default: return nil
        }
    }

    private static func day(_ iso: String) -> Date? {
        let parts = iso.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return Calendar.current.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }
}

struct NextUp: View {
    let today: Today
    let next: [NextTask]
    let staleSince: Date?
    let palette: Palette
    let family: WidgetFamily

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let first = next.first {
                if family == .systemMedium {
                    if next.count > 1 {
                        GeometryReader { geo in
                            HStack(alignment: .top, spacing: 16) {
                                focal(first, lines: 2, font: .title3.weight(.semibold))
                                    .frame(width: (geo.size.width - 16) * 0.6, alignment: .leading)
                                then(lines: 1)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                        }
                    } else {
                        focal(first, lines: 2, font: .title3.weight(.semibold))
                    }
                } else {
                    focal(first, lines: 3, font: .title2.weight(.semibold))
                    if next.count > 1 {
                        then(lines: 2)
                    }
                }
            } else {
                Text(today.tasks.contains(where: \.done) ? "widget.clear" : "widget.nothingPlanned")
                    .font(.subheadline)
                    .foregroundStyle(palette.muted)
            }
            Spacer(minLength: 0)
            if let staleSince {
                HStack {
                    Spacer(minLength: 8)
                    Text("widget.updated \(staleSince, format: .dateTime.hour().minute())")
                }
                .font(.caption2)
                .foregroundStyle(palette.muted)
            }
        }
    }

    private func focal(_ task: NextTask, lines: Int, font: Font) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            if let parent = task.parentTitle {
                Text("widget.stepOf \(parent)")
                    .font(.subheadline)
                    .foregroundStyle(palette.muted)
                    .lineLimit(1)
            }
            Toggle(isOn: false, intent: ToggleTaskIntent(id: task.id, done: true)) {
                Text(task.title)
            }
            .toggleStyle(CheckStyle(palette: palette, lines: lines))
            .font(font)
            .accessibilityHint(task.reasonText(on: today.date) ?? Text(verbatim: ""))
            if let reason = task.reasonText(on: today.date) {
                reason
                    .font(.subheadline)
                    .foregroundStyle(palette.muted)
                    .lineLimit(1)
            }
        }
    }

    private func then(lines: Int) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("widget.then")
                .font(.caption)
                .foregroundStyle(palette.muted)
            ForEach(next.dropFirst().prefix(2)) { task in
                TaskRow(task: TodayTask(id: task.id, title: task.title, quadrant: nil, done: false, nested: false, locked: false), palette: palette, lines: lines)
            }
        }
        .font(family == .systemMedium ? .footnote : .subheadline)
    }
}
