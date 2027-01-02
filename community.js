// Community calendar. a = first day, b = last day. Each one drops off by itself the day after it ends.
// Only add dates confirmed on the organizer's or the City's page. No parties, candidates or campaigns.
const TODAY=(/[?&]on=(\d{4}-\d\d-\d\d)/.exec(location.search)||[])[1]||new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
const EVENTS=[
{a:'2027-01-13',b:'2027-01-13',t:'The Faces of Entrepreneurship',p:'A DreamWeek morning for people who own a business, or want to. Free headshots, good talks and people worth meeting, 10:00 to 1:00.',w:'Rendon Entrepreneurial Center, 2612 W. Southcross Blvd. It’s free, but save your spot, and sign up early for the headshot.',u:'https://dreamweek.org/event/faces-of-entrepreneurship/',l:'Save Your Spot'},
{a:'2027-01-15',b:'2027-01-31',t:'DreamWeek San Antonio',p:'Seventeen days of talks, service days, music and shared tables, all over the city.',w:'Most events are free. Sign up online.',u:'https://dreamweek.org/schedule/',l:'See the Schedule'},
{a:'2027-01-18',b:'2027-01-18',t:'Martin Luther King Jr. March',p:'One of the largest in America. Line up from 9:00, and step off at 10:00 in the morning.',w:'Dr. Martin Luther King Jr. Academy, 3501 Martin Luther King Jr. Drive, to Pittman-Sullivan Park',u:'https://www.sa.gov/Directory/Initiatives/MLK/Events/March'},
{a:'2027-02-01',b:'2027-02-28',t:'Black History Month',p:'Learn the stories of the people who built this city.',w:'San Antonio African American Community Archive and Museum',u:'https://www.saaacam.org/',l:'Visit SAAACAM'},
{a:'2027-02-11',b:'2027-02-28',t:'San Antonio Stock Show & Rodeo',p:'Run by volunteers, and it raises scholarship money for Texas kids.',u:'https://www.sarodeo.com/'},
{a:'2027-02-27',b:'2027-02-27',t:'Basura Bash',p:'Clean up the river and creeks with thousands of neighbors. Bring a crew, gloves and boots.',w:'Sites all over San Antonio. Registration is online.',u:'https://basurabash.org/',l:'Sign Up Your Crew'},
{a:'2027-03-01',b:'2027-03-31',t:'Women’s History Month',p:'Honor the women who build. Women in Construction Week is March 7 to 13.'},
{a:'2027-03-02',b:'2027-03-02',t:'Texas Independence Day',p:'Remember the Alamo, and everybody who was there.',w:'The Alamo fell March 6, 1836.'},
{a:'2027-04-15',b:'2027-04-25',t:'Fiesta San Antonio',p:'The party with a purpose. More than 100 local nonprofits put it on.',u:'https://fiestasanantonio.org/'},
{a:'2027-05-31',b:'2027-05-31',t:'Memorial Day',p:'For the ones who didn’t come home.'},
{a:'2027-06-19',b:'2027-06-19',t:'Juneteenth',p:'Freedom reached Texas on this day in 1865.'},
{a:'2027-07-04',b:'2027-07-04',t:'Independence Day, and a Day to Remember',p:'We celebrate our country, and we remember the families who lost so much in the Hill Country flood of July 4, 2025.',u:'https://rebuildkerr.org/',l:'Help Them Rebuild'},
{a:'2027-11-01',b:'2027-11-02',t:'Día de los Muertos',p:'Remember the people we love. San Antonio has one of the biggest celebrations in the country.'},
{a:'2027-11-11',b:'2027-11-11',t:'Veterans Day',p:'Thank you to everybody who served. This is Military City, USA.'},
{a:'2027-11-25',b:'2027-11-25',t:'Raul Jimenez Thanksgiving Dinner',p:'A San Antonio tradition since 1979. Thousands of free meals, served by volunteers.',w:'Henry B. Gonzalez Convention Center. Volunteer sign-up usually opens in the fall.'}];
const COMING=()=>{const c=new Date(TODAY+'T12:00');c.setDate(c.getDate()+180);const k=c.toLocaleDateString('en-CA');const L=EVENTS.filter(e=>e.b>=TODAY&&e.a<=k).sort((x,y)=>x.a<y.a?-1:1);return L.length?L:EVENTS.filter(e=>e.b>=TODAY).slice(0,4)};
