import Image from "next/image";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import type { ProfileRow } from "@/shared/supabase/types";
import type { StoredCharacterRecord } from "@/modules/characters/db";
import { CHARACTER_ROUTES } from "@/modules/characters/routes";
import { getRoleHomeRoute } from "@/modules/system-security/auth";
import { AccountSettingsForm } from "../components/AccountSettingsForm";

interface AccountSettingsPageProps {
  profile: ProfileRow;
  selectedCharacter?: StoredCharacterRecord | null;
}

export function AccountSettingsPage({
  profile,
  selectedCharacter = null,
}: AccountSettingsPageProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Account Settings"
        description="Manage your display name and password."
        primaryAction={
          <Button asChild variant="outline">
            <Link href={getRoleHomeRoute(profile.role)}>Back to portal</Link>
          </Button>
        }
      />

      {profile.role === "student" ? (
        <Card>
          <CardHeader>
            <CardTitle>Playable Character</CardTitle>
            <CardDescription>
              Your chosen hero represents you in 2D worlds and boss battles.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {selectedCharacter ? (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border bg-muted/20 p-1">
                  <Image
                    src={selectedCharacter.portraitPath}
                    alt={`${selectedCharacter.name} portrait`}
                    width={56}
                    height={56}
                    unoptimized
                    style={{ imageRendering: "pixelated" }}
                    className="h-14 w-14 object-contain"
                  />
                </div>
              ) : null}
              <div>
                <p className="text-sm font-medium">
                  {selectedCharacter
                    ? selectedCharacter.name
                    : "No character selected yet"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {selectedCharacter
                    ? selectedCharacter.theme
                    : "Choose from 5 adventurers before entering a learning world."}
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`${CHARACTER_ROUTES.select}?redirect=/account`}>
                {selectedCharacter ? "Change Character" : "Choose Character"}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <AccountSettingsForm profile={profile} />
    </div>
  );
}
