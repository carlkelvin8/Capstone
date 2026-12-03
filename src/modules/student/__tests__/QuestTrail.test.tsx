import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { QuestTrail } from "../components/QuestTrail";
afterEach(cleanup);
it("keeps locked destinations noninteractive while available quests link to actual gameplay",()=>{
  render(<QuestTrail playHref="/student/play/world-1" quests={[
    {id:"q1",title:"Fraction bridge",description:"Learn equal parts.",xp_reward:100,progressStatus:"available"},
    {id:"q2",title:"Guardian gate",description:"Finish the first chapter.",xp_reward:150,progressStatus:"locked"},
  ]}/>);
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByRole("link",{name:/Enter the adventure/})).toHaveAttribute("href","/student/play/world-1");
  expect(screen.getByText(/Complete the prerequisite/)).toBeTruthy();
});
