# Guild Manager

The guild's own vocabulary: what the admins and members of the guild call things, so code, specs and
conversations name each concept the same way.

## Federation

**Federation** (UI: "Liên đoàn Mèo Mập"):
The group of **Guilds** that share one Discord server and one app.
_Avoid_: alliance, server, tenant

**Guild** (UI: "Bang"), e.g. "Mèo Mập Giang Hồ", "Mèo Mập Lon Ton":
One team of characters inside the **Federation**, with its own schedule, line-ups, tactics, events,
Discord channels and Discord role, managed apart from every other Guild.
_Avoid_: clan, team, Discord guild (Discord's word for the whole server)

## Access

**Admin** (UI: "ADMIN"):
A member with every power in the app over every **Guild** of the **Federation**, including deciding
who is a Manager and what each Manager may do.
_Avoid_: officer, quản trị, superuser

**Guild Leader** (UI: "Đương Gia"):
A member with every power over their own **Guild**, including deciding who in it is a Manager and
what each Manager may do, and no power over any other Guild.
_Avoid_: guild admin, admin bang, chief, owner

**Manager** (UI: "Quản lý"):
A member who holds the Grants an Admin or their **Guild Leader** gave them personally, over their own
**Guild** only, and nothing beyond a Member otherwise.
_Avoid_: moderator, officer, sub-admin

**Member** (UI: "Bang chúng"):
A character of exactly one **Guild** with no management power: they act only on their own attendance
and leaves.
_Avoid_: user, player

**Capability**:
One named area of guild management, such as building teams or editing tactics, granted to a
Manager as a whole.
_Avoid_: route, tab, permission group

**Grant**:
One Capability or one admin Discord command given to one specific Manager.
_Avoid_: role assignment, permission set

## Line-up on Discord

**Formation announcement** (UI: "Thông báo đội hình"):
The one message posted into the guild's battle channel that shows a battle day's line-up to the
whole guild.
_Avoid_: notify, broadcast, post

**Team notice** (UI: "Nhắn riêng"):
A direct message to one placed member, for one match, telling them which team they are in.
_Avoid_: DM, member notification, announcement

**Announcement note** (UI: "Lưu ý thêm"):
Optional text an admin writes for one send, shown first in the Formation announcement and in every
Team notice of that send.
_Avoid_: message, extra announcement, thông báo thêm

## Attendance on Discord

**Attendance reminder** (UI: "Nhắc điểm danh"):
A message posted into a **Guild**'s battle channel that pings the characters, of any role, who have not answered the
battle days whose attendance deadline is near.
_Avoid_: ping (the mention inside it, not the message), DM, nhắc riêng

## Cat race

**Draw** (UI: "đua"):
The server's pick of one winning ticket for a prize; it alone decides who wins.
_Avoid_: spin, roll, quay

**Staging**:
The race the screen plays to show a draw that has already happened; it never changes the winner.
_Avoid_: scenario, simulation

**Reveal point**:
The moment in a race before which the winner moves exactly like any other cat.
_Avoid_: blend point, tell

**Contender**:
A cat picked at random to sprint for the line alongside the winner after the reveal point.
_Avoid_: decoy, dark horse, runner-up role

**Photo finish** (UI: "Ảnh đích"):
The close-up of the first two cats at the line, shown after every race.
_Avoid_: finish shot, close finish

**Commentary** (UI: "Bình luận"):
The running lines that narrate a race as it plays; they never name the winner before the line.
_Avoid_: caption, ticker, chatter

**Finish camera**:
The late part of a race where the last stretch of track spreads out toward the line, so the front
of the field looks farther apart while every cat keeps its size.
_Avoid_: zoom, close-up

**Reveal** (UI: "Kết quả chính thức"):
The beat after the photo finish that calls third and second place before the winner card opens.
_Avoid_: result animation, announcement

**Featured race** (UI: "Bảng vàng"):
An ended event whose winners the guild chose to show to every visitor of its public page.
_Avoid_: showcase, pinned race, quay thưởng

## Attendance

**Fought battle** (UI: "Đã đánh"):
A battle day whose battle time has passed. A locked battle day is not yet a fought battle: its
attendance can no longer be answered, but the battle is still to come.
_Avoid_: past battle, closed battle, locked battle

**Auto-attend** (UI: "Tự động điểm danh"):
A member's standing "Có" for every battle day still open while it is on, until they turn it off. A
button the member pressed, or a leave, wins over it on that day.
_Avoid_: auto-yes, always present, luôn có mặt

## Class survey

**Class survey** (UI: "Khảo sát lưu phái"):
A named round with a deadline in which each member says whether they keep their class or move to
another one, and how sure they are, ahead of a game update. It only shows the guild's line-up; it
never changes the class on a member's profile.
_Avoid_: poll, vote, form

**Class outlook** (UI: "Lực lượng lưu phái"):
The guild's head-count per class before and after a game update, read from a Class survey: members
who have not answered count at their current class on both sides, and a planned move is split into
sure and still-considering. With no survey it is just the current line-up.
_Avoid_: class forecast, class distribution

## Teams

**Team color** (UI: "Màu đội"):
The one colour from a fixed set that marks a team wherever it appears: its column in the team
grid, the Formation announcement image, and its token on every tactic map. A team that has not
chosen one keeps the colour of its default group.
_Avoid_: card colour, theme, team group

**Team icon** (UI: "Biểu tượng đội"):
An optional symbol from a fixed set, shown before a team's name, that says the team's role, such as
Công, Thủ, Trụ or a lane.
_Avoid_: badge, avatar, insignia

**Guest** (UI: "Khách"):
A player from outside the **Guild**, known only by a name and a class, whom a **Guild** keeps on
its own list to fill places in scrim line-ups. A Guest never signs in, never answers attendance,
and never plays in a Guild War.
_Avoid_: outsider, sub, mercenary, ngoại bang, guest member

**Bond** (UI: "Nhất Tuyến Khiên"):
A pair of Members of one **Guild** whose characters are close enough in the game to get a stat bonus
when they stand in the same team. It has no direction and no level: either Member may declare it or
remove it for both.
_Avoid_: friendship, intimacy, link, thân mật

## Tactics

**Insignia** (UI: "Quân hiệu"):
One of the fixed named roles the tactic palette always offers, such as Đội công or Trinh sát. Its
icon is fixed; the guild may give it its own name in place of the default one.
_Avoid_: built-in token, role token, default preset

**Token preset** (UI: "Custom"):
A token the guild adds to the tactic palette itself, with its own name and icon.
_Avoid_: custom insignia, saved token

**Placed token**:
A token dropped on a tactic map. It keeps the name and icon it had when placed, so a later rename
of its Insignia or Token preset never changes an existing tactic.
_Avoid_: linked token, token instance

## POV

**POV** (UI: "POV"):
One member's recording of one match they fought, submitted as a link and shown with the team name
and class they had when they submitted it. A member has at most one visible POV per match; a new
link replaces the old one rather than editing it.
_Avoid_: video, clip, record

**POV view** (UI: "Lượt xem"):
One time a member opened a POV in the app. Opening the same POV twice is two views.
_Avoid_: hit, impression, click

## Screens

**Focus mode** (UI: "Toàn màn hình"):
A screen's own view that covers the whole window and keeps only that screen's main work, such as
the team grid, the race, or the tactic map.
_Avoid_: fullscreen mode, cinema mode, presentation mode
